/** @central What every flower of every world has in common, whatever draws it: the layers of its skin and the leaves on its stem. `flowerGrown` gives a spot on any part its layers (mappings/textures/tissue.wgsl.ts): petals, green leaves, the skin of the stem and the heart. A shader says where the spot lies on its part in metres, as `vec4f(aside, along, long, wide)`, and calls `flowerSheet` before its first branch, because it measures the pixel; A petal that only knows how far along it a spot lies, and how far from its middle, asks `sheetAlong`, which finds its length by itself. Then it multiplies its paint by `tone` and leans its normal by `flowerNormal`. `flowerLeafOf` stands a leaf on a stem: lower ones are longer, they turn round it by the golden angle and arch outward. The edge of a petal and of a leaf is a curve and no polygon: the mesh only leaves room for it (`petalRoom`, `leafRoom`), and `isOffFlower` cuts it in the picture. A new flower takes all of it from here; lint/flowers-wear-layers.js sees to that. */
import { HEART_TISSUE, LEAF_TISSUE, PETAL_TISSUE, STEM_TISSUE, TISSUE_WGSL, tissueWgsl } from '../../techniques/index.ts';
import { FLOWER_LEAVES, FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FLOWER_BODY = {
  leaf: { from: 0.08, until: 0.52, lowest: 0.56, highest: 0.26, longest: 0.24, slim: [0.15, 0.36], widestAt: 0.72, teeth: { deep: 0.07, many: 17 }, folds: 0.2, rises: 0.82, falls: 0.78, out: [0.6, 0.34] },
  room: { wider: 1.06, around: 0.1 },
  frill: { deep: 0.045, many: 2.5 },
  floret: { reach: 0.86, cuts: 0.42 },
  green: [0.085, 0.19, 0.035],
  lets: 0.5,
  veined: 2.4,
} as const;

const L = FLOWER_BODY.leaf;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export const FLOWER_SKIN_WGSL = `
${TISSUE_WGSL}
${tissueWgsl('petalGrown', PETAL_TISSUE)}
${tissueWgsl('leafGrown', LEAF_TISSUE)}
${tissueWgsl('stemGrown', STEM_TISSUE)}
${tissueWgsl('heartGrown', HEART_TISSUE)}
const LEAF_GREEN = ${vec3([...FLOWER_BODY.green])};

fn flowerSheet(sheet: vec4f, chance: f32, vivid: f32) -> Sheet {
  return sheetOf(sheet.xy, sheet.zw, chance, vivid);
}

fn sheetAlong(along: f32, fromMiddle: vec3f, across: vec3f, down: vec3f, wideToLong: f32, chance: f32) -> Sheet {
  let flat = normalize(cross(across, down));
  let climb = leanedBy(vec2f(dpdx(along), dpdy(along)), flat, across, down);
  let long = 1.0 / max(length(climb), 1e-4);
  return sheetOf(vec2f(dot(fromMiddle, cross(flat, climb * long)), along * long), long * vec2f(1.0, wideToLong), chance, 1.0);
}

fn flowerGrown(part: f32, sheet: Sheet) -> Grown {
  if (part == ${f(FLOWER_PART.stem)}) {
    return stemGrown(sheet);
  }
  if (part == ${f(FLOWER_PART.heart)}) {
    return heartGrown(sheet);
  }
  if (part <= ${f(FLOWER_PART.leaf)}) {
    return leafGrown(sheet);
  }
  return petalGrown(sheet);
}

fn flowerNormal(grown: Grown, n: vec3f, across: vec3f, down: vec3f) -> vec3f {
  if (all(grown.climbs == vec2f(0.0))) {
    return n;
  }
  let flat = normalize(cross(across, down));
  return normalize(n - leanedBy(grown.climbs, flat, across, down));
}

fn petalHalf(along: f32, widest: f32, roundness: f32) -> f32 {
  let row = select(0.5 + 0.5 * (along - widest) / (1.0 - widest), 0.5 * along / widest, along < widest);
  let arch = sin(${f(Math.PI)} * clamp(row, 0.0, 1.0));
  let kite = 1.0 - abs(2.0 * clamp(row, 0.0, 1.0) - 1.0);
  return mix(kite, sqrt(max(arch, 0.0)), roundness);
}

fn petalRoom(along: f32, widest: f32, roundness: f32) -> f32 {
  return ${f(FLOWER_BODY.room.wider)} * max(petalHalf(along, widest, roundness), max(petalHalf(along - ${f(FLOWER_BODY.room.around)}, widest, roundness), petalHalf(along + ${f(FLOWER_BODY.room.around)}, widest, roundness)));
}

fn leafWidth(along: f32) -> f32 {
  return sin(${f(Math.PI)} * pow(clamp(along, 0.0, 1.0), ${f(L.widestAt)}));
}

fn leafRoom(along: f32) -> f32 {
  return select(0.0, ${f(FLOWER_BODY.room.wider)} * max(leafWidth(along), max(leafWidth(along - ${f(FLOWER_BODY.room.around)}), leafWidth(along + ${f(FLOWER_BODY.room.around)}))), along > 0.0 && along < 1.0);
}

fn isOffFlower(part: f32, sheet: Sheet, widest: f32, roundness: f32) -> bool {
  let along = sheet.at.y / sheet.long;
  let aside = 2.0 * abs(sheet.at.x) / sheet.wide;
  if (part <= ${f(FLOWER_PART.leaf)}) {
    return aside > leafWidth(along) * (1.0 - ${f(L.teeth.deep)} * fract(along * ${f(L.teeth.many)}));
  }
  let frilled = ${f(FLOWER_BODY.frill.deep)} * roundness * (0.5 - 0.5 * cos(${f(2 * Math.PI * FLOWER_BODY.frill.many)} * sheet.at.x / sheet.wide + sheet.chance * 6.0));
  return part >= 0.0 && aside > petalHalf(along / (1.0 - frilled), widest, roundness);
}

fn isOffFloret(on: vec2f) -> bool {
  return length(on) > ${f(FLOWER_BODY.floret.reach)} * (1.0 - ${f(FLOWER_BODY.floret.cuts)} * (1.0 - abs(cos(2.5 * atan2(on.y, on.x)))));
}
`;

export const FLOWER_LEAF_WGSL = `
struct FlowerLeaf {
  world: vec3f,
  normal: vec3f,
  sheet: vec4f,
  rise: f32,
}

fn flowerLeafOf(place: vec4f, root: vec3f, up: vec3f, bend: vec3f, tall: f32, spin: f32, seed: f32, share: f32) -> FlowerLeaf {
  let which = ${f(FLOWER_PART.leaf)} - place.x;
  let chance = chancesOf(which + 30.0, seed);
  let rank = (which + 0.6 * chance.x) / ${f(FLOWER_LEAVES)};
  let rise = mix(${f(L.from)}, ${f(L.until)}, rank);
  let angle = spin + which * ${f(GOLDEN)};
  let east = eastOf(up);
  let radial = east * cos(angle) + cross(up, east) * sin(angle);
  let side = cross(up, radial);
  let long = min(tall * mix(${f(L.lowest)}, ${f(L.highest)}, rank), ${f(L.longest)}) * (0.8 + 0.4 * chance.y) * share;
  let wide = long * mix(${L.slim.map(f).join(', ')}, fract(seed * 5.3)) * (0.9 + 0.2 * chance.z);
  let along = place.y;
  let half = 0.5 * wide * leafRoom(along);
  let heading = normalize(radial * (${f(L.out[0])} + ${f(2 * L.out[1])} * along) + up * (${f(L.rises)} - ${f(2 * L.falls)} * along));
  let face = cross(heading, side);
  let arch = radial * (${f(L.out[0])} * along + ${f(L.out[1])} * along * along) + up * (${f(L.rises)} * along - ${f(L.falls)} * along * along);
  let world = root + (up * rise + bend * rise * rise) * tall + arch * long + side * place.z * half + face * abs(place.z) * half * ${f(2 * L.folds)};
  return FlowerLeaf(world, normalize(face - side * place.z * ${f(1.6 * L.folds)}), vec4f(place.z * half, along * long, long, wide), rise + 0.2 * along);
}
`;
