/** @central What every flower of every world has in common, whatever draws it: the layers of its skin and the leaves on its stem. `flowerGrown` gives a spot on any part its layers (mappings/textures/tissue.wgsl.ts): petals, green leaves, the skin of the stem and the heart. A shader says where the spot lies on its part in metres, as `vec4f(aside, along, long, wide)`, and calls `flowerSheet` before its first branch, because it measures the pixel; A petal that only knows how far along it a spot lies, and how far from its middle, asks `sheetAlong`, which finds its length by itself. Then it multiplies its paint by `tone` and leans its normal by `flowerNormal`. `flowerLeafOf` stands a leaf on a stem: lower ones are longer, they turn round it by the golden angle and arch outward. The edge of a petal and of a leaf is a curve and no polygon: the mesh only leaves room for it (`petalRoom`, `leafRoom`), and `isOffFlower` cuts it in the picture. A shader that also draws living wood already has the kit both are made with, and takes `FLOWER_SKIN_BESIDE_WOOD_WGSL`. A new flower takes all of it from here; lint/flowers-wear-layers.js sees to that. */
import { HEART_TISSUE, LEAF_AGE_WGSL, LEAF_TISSUE, PETAL_TISSUE, STEM_TISSUE, TISSUE_SHAPES_WGSL, TISSUE_WGSL, tissueWgsl } from '../../techniques/index.ts';
import { FLOWER_LEAVES, FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { FLOWER_LIFE, LEAF_FORM_NAMES, LEAF_FORMS } from '../../world/flower-habit.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FLOWER_BODY = {
  leaf: { lowest: 0.56, highest: 0.26, longest: 0.24, folds: 0.2, out: [0.6, 0.34], lobesLean: 0.3 },
  room: { wider: 1.06, around: 0.1 },
  frill: { deep: 0.045, torn: 0.2, many: 2.5 },
  floret: { reach: 0.86, cuts: 0.42 },
  green: [0.085, 0.19, 0.035],
  cup: { open: 0.24, bud: 0.42 },
  dry: [1.05, 0.6, 0.28],
  brown: [0.13, 0.07, 0.025],
  thin: [0.55, 1.1],
  lets: 0.5,
  veined: 1.6,
} as const;

const L = FLOWER_BODY.leaf;
const A = FLOWER_LIFE;
const pair = (values: readonly number[]): string => `vec2f(${values.map(f).join(', ')})`;
const formsWgsl = LEAF_FORM_NAMES.map((name) => LEAF_FORMS[name]).map(({ slim, teeth, lobes, widest, from, until, rises, falls, longer }) => `LeafForm(${[pair(slim), pair(teeth), pair(lobes), pair([from, until]), pair([rises, falls]), f(widest), f(longer)].join(', ')})`);
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const SKIN_WGSL = `
${LEAF_AGE_WGSL}
${tissueWgsl('petalGrown', PETAL_TISSUE)}
${tissueWgsl('leafGrown', LEAF_TISSUE)}
${tissueWgsl('stemGrown', STEM_TISSUE)}
${tissueWgsl('heartGrown', HEART_TISSUE)}
struct LeafForm {
  slim: vec2f,
  teeth: vec2f,
  lobes: vec2f,
  sits: vec2f,
  arch: vec2f,
  widest: f32,
  longer: f32,
}

const LEAF_FORMS = array<LeafForm, ${formsWgsl.length}>(
  ${formsWgsl.join(',\n  ')}
);

struct Life {
  opens: f32,
  withers: f32,
}

struct Habit {
  life: Life,
  form: f32,
}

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

fn leafWidth(along: f32, form: LeafForm) -> f32 {
  return sin(${f(Math.PI)} * pow(clamp(along, 0.0, 1.0), form.widest));
}

fn leafRoom(along: f32, form: LeafForm) -> f32 {
  return select(0.0, ${f(FLOWER_BODY.room.wider)} * max(leafWidth(along, form), max(leafWidth(along - ${f(FLOWER_BODY.room.around)}, form), leafWidth(along + ${f(FLOWER_BODY.room.around)}, form))), along > 0.0 && along < 1.0);
}

fn ageOfLeaf(sheet: Sheet, life: Life) -> f32 {
  return max(leafAge(sheet.chance, 0.0), life.withers);
}

fn isOffFlower(part: f32, sheet: Sheet, widest: f32, roundness: f32, habit: Habit) -> bool {
  let along = sheet.at.y / sheet.long;
  let aside = 2.0 * abs(sheet.at.x) / sheet.wide;
  if (part <= ${f(FLOWER_PART.leaf)}) {
    let form = LEAF_FORMS[u32(habit.form)];
    let leaning = along - ${f(L.lobesLean)} * aside * sheet.wide / sheet.long;
    let lobed = 0.5 - 0.5 * cos(${f(2 * Math.PI)} * (leaning * form.lobes.y + 0.25 * sheet.chance * sign(sheet.at.x)));
    return aside > leafWidth(along, form) * (1.0 - form.teeth.x * fract(along * form.teeth.y)) * (1.0 - form.lobes.x * lobed * (1.0 - smoothstep(0.86, 1.0, along))) || agedLeaf(sheet, ageOfLeaf(sheet, habit.life)).isEaten;
  }
  let frilled = mix(${f(FLOWER_BODY.frill.deep)}, ${f(FLOWER_BODY.frill.torn)}, habit.life.withers * sheet.chance) * roundness * (0.5 - 0.5 * cos(${f(2 * Math.PI * FLOWER_BODY.frill.many)} * sheet.at.x / sheet.wide + sheet.chance * 40.0));
  return part >= 0.0 && aside > petalHalf(along / (1.0 - frilled), widest, roundness);
}

fn isOffFloret(on: vec2f) -> bool {
  return length(on) > ${f(FLOWER_BODY.floret.reach)} * (1.0 - ${f(FLOWER_BODY.floret.cuts)} * (1.0 - abs(cos(2.5 * atan2(on.y, on.x)))));
}

fn petalInTime(paint: vec3f, sheet: Sheet, life: Life, inCup: f32) -> vec3f {
  let along = sheet.at.y / sheet.long;
  let aside = 2.0 * abs(sheet.at.x) / sheet.wide;
  let closed = 1.0 - life.opens;
  let sepal = inCup * (1.0 - smoothstep(-0.03, 0.03, along - (${f(FLOWER_BODY.cup.open)} + ${f(FLOWER_BODY.cup.bud)} * closed) * (1.0 - aside * aside)));
  let grey = dot(paint, vec3f(0.3, 0.55, 0.15));
  let wavers = 0.1 * sin(aside * 7.0 + sheet.chance * 50.0) + 0.06 * sin(along * 23.0 + sheet.chance * 90.0);
  let dry = smoothstep(0.0, 0.35, max(along, 0.85 * aside) + wavers + 0.14 * sheet.chance + 1.1 * life.withers - 1.12);
  let faded = mix(mix(paint, vec3f(grey), 0.4 * life.withers), 0.55 * paint + LEAF_GREEN, 0.45 * closed);
  let crisped = mix(faded, (0.05 + 0.6 * grey) * ${vec3([...FLOWER_BODY.dry])}, 0.9 * dry);
  return mix(crisped, LEAF_GREEN * (0.9 + 0.5 * along), sepal);
}

fn lightThroughPetal(paint: vec3f, sheet: Sheet) -> vec3f {
  let thin = mix(${FLOWER_BODY.thin.map(f).join(', ')}, clamp(2.0 * abs(sheet.at.x) / sheet.wide + 0.6 * sheet.at.y / sheet.long - 0.4, 0.0, 1.0));
  let most = max(paint.r, max(paint.g, max(paint.b, 1e-4)));
  return paint * pow(paint / most, vec3f(0.7)) * thin;
}

fn leafInTime(paint: vec3f, sheet: Sheet, life: Life) -> vec3f {
  return witheredPaint(paint, agedLeaf(sheet, ageOfLeaf(sheet, life)));
}
`;

export const FLOWER_SKIN_WGSL = `
${TISSUE_WGSL}${SKIN_WGSL}`;
export const FLOWER_SKIN_BESIDE_WOOD_WGSL = `
${TISSUE_SHAPES_WGSL}${SKIN_WGSL}`;

export const FLOWER_LEAF_WGSL = `
fn greenHere(felt: vec4f) -> vec3f {
  let fed = mix(vec3f(1.0), select(${vec3([...A.place.poor])}, ${vec3([...A.place.fed])}, felt.z > 0.0), abs(felt.z));
  return mix(fed, fed * ${vec3([...A.place.cold])}, felt.w) * mix(1.0, ${f(A.place.parched)}, max(-felt.x, 0.0));
}

fn tallHere(felt: vec4f) -> f32 {
  return (1.0 + ${f(A.place.reaches)} * felt.y) * (1.0 + ${f(A.place.feeds)} * felt.z) * (1.0 - ${f(A.place.stunts)} * felt.w);
}

fn lifeOf(seed: f32, damp: f32) -> Life {
  let thirst = max(-damp, 0.0) - 0.3 * max(damp, 0.0);
  let stage = fract(seed * 17.31 + 0.13);
  return Life(smoothstep(${f(A.closedUntil)}, ${f(A.budUntil)}, stage), smoothstep(${f(A.withersFrom)} - ${f(A.thirst)} * thirst, 1.0, stage));
}

fn sideOfStem(up: vec3f, spin: f32) -> vec3f {
  let east = eastOf(up);
  return east * cos(spin * 3.7) + cross(up, east) * sin(spin * 3.7);
}

fn stemAt(root: vec3f, up: vec3f, bend: vec3f, tall: f32, along: f32, spin: f32) -> vec3f {
  let bows = ${f(A.bow)} * (sin(${f(Math.PI)} * along) + 0.45 * sin(${f(2 * Math.PI)} * along) * sin(spin * 5.3));
  return root + (up * along + bend * along * along + sideOfStem(up, spin) * bows) * tall;
}

fn stemThickness(along: f32) -> f32 {
  return mix(1.35, 0.8, along) + 0.9 * smoothstep(0.94, 1.0, along);
}

fn noddedAxis(axis: vec3f, up: vec3f, spin: f32, life: Life) -> vec3f {
  let nods = ${f(A.nods.bud)} * (1.0 - life.opens) + ${f(A.nods.spent)} * life.withers;
  let side = normalize(sideOfStem(up, spin + 1.0) - axis * dot(sideOfStem(up, spin + 1.0), axis));
  return axis * cos(nods) + side * sin(nods);
}

struct PetalPose {
  lift: f32,
  wide: f32,
  long: f32,
  ruffles: f32,
}

fn petalInLife(life: Life, lift: f32, chance: vec3f) -> PetalPose {
  let opened = mix(${f(A.bud.lift)}, lift, life.opens);
  let fallen = mix(opened, ${f(A.spent.lift[0])} + ${f(A.spent.lift[1])} * chance.y, life.withers * (0.55 + 0.45 * chance.x));
  let kept = step(${f(A.spent.loses)} * life.withers, fract(chance.z * 7.13));
  return PetalPose(
    fallen,
    mix(${f(A.bud.wide)}, 1.0, life.opens) * (1.0 - ${f(A.spent.wide)} * life.withers) * kept,
    mix(${f(A.bud.long)}, 1.0, life.opens) * (1.0 - ${f(A.spent.long)} * life.withers * chance.z) * kept,
    (0.05 + 0.3 * life.withers) * sin(chance.x * 40.0),
  );
}

struct FlowerLeaf {
  world: vec3f,
  normal: vec3f,
  sheet: vec4f,
  rise: f32,
}

fn flowerLeafOf(place: vec4f, root: vec3f, up: vec3f, bend: vec3f, tall: f32, spin: f32, seed: f32, share: f32, habit: Habit) -> FlowerLeaf {
  let form = LEAF_FORMS[u32(habit.form)];
  let which = ${f(FLOWER_PART.leaf)} - place.x;
  let chance = chancesOf(which + 30.0, seed);
  let rank = (which + 0.6 * chance.x) / ${f(FLOWER_LEAVES)};
  let rise = mix(form.sits.x, form.sits.y, rank);
  let angle = spin + which * ${f(GOLDEN)};
  let east = eastOf(up);
  let radial = east * cos(angle) + cross(up, east) * sin(angle);
  let side = cross(up, radial);
  let long = min(tall * mix(${f(L.lowest)}, ${f(L.highest)}, rank), ${f(L.longest)}) * form.longer * (0.8 + 0.4 * chance.y) * share;
  let wide = long * mix(form.slim.x, form.slim.y, fract(seed * 5.3)) * (0.9 + 0.2 * chance.z);
  let along = place.y;
  let half = 0.5 * wide * leafRoom(along, form);
  let rises = form.arch.x * (1.0 - 0.45 * habit.life.withers) + 0.25 * (chance.x - 0.5);
  let falls = form.arch.y * (1.0 + 0.7 * habit.life.withers * chance.y) + 0.3 * (chance.z - 0.5);
  let heading = normalize(radial * (${f(L.out[0])} + ${f(2 * L.out[1])} * along) + up * (rises - 2.0 * falls * along));
  let face = cross(heading, side);
  let arch = radial * (${f(L.out[0])} * along + ${f(L.out[1])} * along * along) + up * (rises * along - falls * along * along);
  let curls = side * sin(along * 3.0) * (chance.y - 0.5) * 0.24;
  let world = stemAt(root, up, bend, tall, rise, spin) + (arch + curls) * long + side * place.z * half + face * abs(place.z) * half * ${f(2 * L.folds)};
  return FlowerLeaf(world, normalize(face - side * place.z * ${f(1.6 * L.folds)}), vec4f(place.z * half, along * long, long, wide), rise + 0.2 * along);
}
`;

export const FLOWER_FELT_WGSL = `
fn feltBy(place: Place) -> vec4f {
  return vec4f(place.damp - 0.5 * max(place.aged, 0.0), place.shaded, place.rich, place.cold);
}
`;
