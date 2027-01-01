/** @central What time does to a leaf, for every leaf of every plant. An `age` of 0 is a leaf just opened and 1 one about to fall. A leaf grows yellow as a whole, dries from its rim and its tip inward, gets dark spots with a pale ring, and insects eat holes that are brown along their edge. `agedLeaf` needs a Sheet (tissue.wgsl.ts) and gives how far each of these has come, `witheredPaint` lays them over the colour of the leaf, and whoever draws it discards where it `isEaten`. `leafAge` shares ages out, so most leaves of a healthy plant are young and a dry or old plant has more old ones. What is smaller than a pixel melts into its mean, and a young leaf costs one comparison. */
import { f, vec3 } from '../../math/wgsl-values.ts';

export const LEAF_AGE = {
  mostlyYoung: 3.2,
  starts: 0.32,
  yellow: { paint: [0.34, 0.22, 0.035], by: 0.7, from: [0.55, 1] },
  dry: { paint: [0.14, 0.08, 0.036], reaches: [1.3, 0.25], soft: 0.1, sways: 0.5, cloud: 0.16, afar: { share: 0.75, from: [0.4, 1] } },
  spots: { share: 0.11, from: [0.35, 1.5], radius: [0.05, 0.3], ring: 1.5, paint: [0.05, 0.026, 0.014] },
  bites: { share: 0.36, chance: 0.5, radius: [0.14, 0.34], ragged: 0.22, edge: 1.16 },
} as const;

const { yellow, dry, spots, bites } = LEAF_AGE;
const pair = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;

export const LEAF_AGE_WGSL = `
struct AgedLeaf {
  yellow: f32,
  dry: f32,
  spot: f32,
  isEaten: bool,
}

fn leafAge(chance: f32, worn: f32) -> f32 {
  return pow(fract(chance * 17.31 + 0.23), ${f(LEAF_AGE.mostlyYoung)} * (1.0 - 0.8 * clamp(worn, 0.0, 1.0)));
}

fn blotOn(sheet: Sheet, metres: f32, radius: vec2f, salt: f32) -> vec2f {
  let place = sheet.at / metres + sheet.chance * 23.0;
  let home = floor(place);
  let dice = tissueDice(home, salt);
  let wide = mix(radius.x, radius.y, dice.x);
  let away = place - home - mix(vec2f(wide), vec2f(1.0 - wide), tissueDice(home, salt + 0.37));
  let turn = atan2(away.y, away.x);
  let wavers = 1.0 + ${f(bites.ragged)} * (0.6 * sin(2.0 * turn + dice.y * 40.0) + 0.4 * sin(5.0 * turn + dice.x * 70.0));
  return vec2f(length(away) / (wide * wavers), dice.y);
}

fn agedAfar(age: f32) -> AgedLeaf {
  return AgedLeaf(${f(yellow.by)} * smoothstep(${pair(yellow.from)}, age), ${f(dry.afar.share)} * smoothstep(${pair(dry.afar.from)}, age), 0.0, false);
}

fn agedLeaf(sheet: Sheet, age: f32) -> AgedLeaf {
  let yellow = ${f(yellow.by)} * smoothstep(${pair(yellow.from)}, age);
  if (age < ${f(LEAF_AGE.starts)}) {
    return AgedLeaf(yellow, 0.0, 0.0, false);
  }
  let pixel = widthOfPixel(sheet);
  let along = clamp(sheet.at.y / sheet.long, 0.0, 1.0);
  let aside = 2.0 * abs(sheet.at.x) / sheet.wide;
  let sways = mottled(sheet, sheet.long * ${f(dry.cloud)}).x;
  let outward = max(aside, along * along) + ${f(dry.sways)} * sways;
  let reached = mix(${pair(dry.reaches)}, age);
  let dried = smoothstep(reached - ${f(dry.soft)}, reached + ${f(dry.soft)}, outward);
  let spotted = blotOn(sheet, sheet.long * ${f(spots.share)}, vec2f(${pair(spots.radius)}), 0.11);
  let isSpot = step(spotted.y, smoothstep(${pair(spots.from)}, age));
  let spot = isSpot * (1.0 - smoothstep(0.8, 1.0, spotted.x)) * stillSeen(sheet.long * ${f(spots.share * spots.radius[1])}, pixel);
  let ring = isSpot * (1.0 - smoothstep(1.0, ${f(spots.ring)}, spotted.x));
  let bite = blotOn(sheet, sheet.long * ${f(bites.share)}, vec2f(${pair(bites.radius)}), 0.53);
  let isBitten = bite.y < age * ${f(bites.chance)} && pixel < sheet.long * ${f(bites.share * bites.radius[0])};
  let singed = select(0.0, 1.0 - smoothstep(1.0, ${f(bites.edge)}, bite.x), isBitten);
  return AgedLeaf(max(yellow, 0.6 * ring), max(dried, singed), spot, isBitten && bite.x < 1.0);
}

fn witheredPaint(paint: vec3f, aged: AgedLeaf) -> vec3f {
  let brightness = dot(paint, vec3f(0.3, 0.6, 0.1));
  let faded = mix(paint, ${vec3(yellow.paint)} * (0.5 + 3.0 * brightness), aged.yellow);
  let dried = mix(faded, ${vec3(dry.paint)} * (0.5 + 3.0 * brightness), aged.dry);
  return mix(dried, ${vec3(spots.paint)}, aged.spot * 0.85);
}
`;
