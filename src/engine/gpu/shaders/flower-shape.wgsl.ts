/** @central The shape and the paint of one little flower, for every place that grows them: the meadows and wild grounds of a planet, the rift and its caves. A shader hands over the kinds it can grow and gets KINDS of them. `bloomPart` puts one corner of a mesh of wildflower-mesh.ts where the stem, heart, petal, floret or blot of a standing flower has it, `bloomPaint` colours it, and `bloomSheet` says where a spot lies on its part, for the layers and leaves every flower takes from flower-body.wgsl.ts. Light is left to the place. `revealedShare` lets fewer flowers show the farther they are. */
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { BLOT_PART } from '../../mesh/wildflower-mesh.ts';
import { linearOf } from '../../world/colour.ts';
import { FEWEST_PETALS, FLOWER_FORMS, type FlowerField, PETAL_TEXTURES, type Wildflower } from '../../world/wildflowers.ts';
import { LEAF_FORM_NAMES } from '../../world/flower-habit.ts';
import { FLOWER_BODY, FLOWER_LEAF_WGSL, FLOWER_SKIN_WGSL } from './flower-body.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

const vec4 = (values: readonly number[]): string => `vec4f(${values.map(f).join(', ')})`;
const paint = (hex: string, last: number): string => vec4([...linearOf(hex), last]);

const kindWgsl = ({ petals, long, wide, widestAt, cup, form, stem, petal, texture, tip, layers, heart, heartShare, leaf }: Wildflower): string =>
  `Wildflower(${vec4([petals, long, wide, widestAt])}, ${vec4([cup, FLOWER_FORMS.indexOf(form), ...stem])}, ${paint(petal, PETAL_TEXTURES.indexOf(texture))}, ${paint(tip, layers)}, ${paint(heart, heartShare)}, ${f(LEAF_FORM_NAMES.indexOf(leaf))})`;

export const revealedWgsl = (revealed: FlowerField['revealed']): string => `
fn revealedShare(away: f32) -> f32 {
  return min(pow(max(${f(revealed.within)} / max(away, ${f(revealed.within)}), 0.0), ${f(revealed.falls)}), 1.0);
}
`;

export const flowerKindsWgsl = (kinds: readonly Wildflower[]): string => `
struct Wildflower {
  shape: vec4f,
  form: vec4f,
  petal: vec4f,
  tip: vec4f,
  heart: vec4f,
  leaf: f32,
}

const KINDS = array<Wildflower, ${kinds.length}>(
  ${kinds.map(kindWgsl).join(',\n  ')}
);
`;

export const FLOWER_SHAPE_WGSL = `
${FLOWER_SKIN_WGSL}
${FLOWER_LEAF_WGSL}
const GOLDEN_ANGLE = 2.39996;
const OPEN_FLOWER = ${f(FLOWER_FORMS.indexOf('open'))};
const SPIKE = ${f(FLOWER_FORMS.indexOf('spike'))};

fn petalTexture(which: u32, base: vec3f, along: f32, aside: f32, seed: f32, seen: f32) -> vec3f {
  var paint = base * mix(0.72, 1.06, smoothstep(0.0, 0.75, along));
  if (which == ${PETAL_TEXTURES.indexOf('speckled')}u) {
    let spot = vec2f(along * 9.0, aside * 5.0);
    let chance = fract(sin(dot(floor(spot), vec2f(12.9898, 78.233)) + seed * 50.0) * 43758.5453);
    let dot = 1.0 - smoothstep(0.16, 0.36, length(fract(spot) - 0.5));
    paint *= 1.0 - 0.6 * dot * step(0.45, chance) * (1.0 - smoothstep(0.45, 0.85, along)) * seen;
  } else if (which == ${PETAL_TEXTURES.indexOf('ringed')}u) {
    paint *= 1.0 - 0.55 * smoothstep(0.16, 0.26, along) * (1.0 - smoothstep(0.38, 0.52, along));
  }
  return paint;
}

struct Leaf {
  world: vec3f,
  normal: vec3f,
  shown: f32,
  sheet: vec4f,
}

fn petalOf(place: vec4f, kind: Wildflower, top: vec3f, axis: vec3f, spin: f32, seed: f32, size: f32, slots: f32, life: Life) -> Leaf {
  let across = min(kind.shape.x, slots);
  let ring = floor(place.x / across);
  let slot = place.x - ring * across;
  let shown = step(ring + 0.5, select(1.0, kind.tip.a, place.w > 0.0));
  let chance = chancesOf(place.x, seed);
  let angle = spin + (slot + 0.5 * ring + 0.22 * (chance.x - 0.5)) / across * 2.0 * PI;
  let east = eastOf(axis);
  let radial = east * cos(angle) + cross(axis, east) * sin(angle);
  let side = cross(axis, radial);
  let pose = petalInLife(life, kind.form.x + 0.35 * ring + 0.25 * (chance.y - 0.5), chance);
  let reach = normalize(radial * cos(pose.lift) + axis * sin(pose.lift));
  let long = kind.shape.y * size * shown * (1.0 - 0.22 * ring) * (0.85 + 0.3 * chance.z) * pose.long;
  let wide = kind.shape.z * size * shown * (1.0 - 0.16 * ring) * max(kind.shape.x / slots, 1.0) * pose.wide;
  let over = normalize(cross(side, reach));
  let bowl = 0.3 * place.z * place.z * wide - (0.22 + 0.3 * (chance.x - 0.5) - 0.6 * life.withers) * place.y * place.y * long + pose.ruffles * place.y * place.z * wide;
  let aside = place.z * select(petalHalf(place.y, kind.shape.w, 1.0), petalRoom(place.y, kind.shape.w, 1.0), place.w > 0.0) * 0.5 * wide;
  let world = top + reach * place.y * long + side * aside - over * bowl;
  return Leaf(world, normalize(-over + side * (place.z * 0.6 + pose.ruffles * place.y) - reach * place.y * 0.3), shown, vec4f(aside, place.y * long, long, wide));
}

fn floretOf(place: vec4f, kind: Wildflower, top: vec3f, foot: vec3f, axis: vec3f, seed: f32, size: f32, slots: f32, eye: vec3f, life: Life) -> Leaf {
  let many = min(kind.shape.x, slots);
  let share = (place.x + 0.5) / many;
  let angle = place.x * GOLDEN_ANGLE + seed * 40.0;
  let east = eastOf(axis);
  let radial = east * cos(angle) + cross(axis, east) * sin(angle);
  let isSpike = kind.form.y == SPIKE;
  let dome = radial * sqrt(share) * kind.shape.z + axis * kind.form.x * kind.shape.z * (1.0 - share) * 0.7;
  let spire = radial * kind.shape.y * mix(0.25, 0.75, share) + normalize(foot - top - axis * 1e-4) * min(distance(foot, top), kind.form.w) * 0.36 * share;
  let middle = top + select(dome * size, spire, isSpike);
  let outward = normalize(select(axis + radial * sqrt(share) * 0.8, radial + axis * 0.5, isSpike));
  let toCamera = normalize(eye - middle);
  let faces = normalize(outward + toCamera * 0.6);
  let side = normalize(cross(faces, axis + radial * 0.1));
  let over = cross(side, faces);
  let broad = kind.shape.y * size * 1.15 * select(1.0, mix(0.55, 1.1, share), isSpike) * sqrt(kind.shape.x / many) * step(place.x + 0.5, many) * mix(0.5, 1.0, life.opens) * (1.0 - 0.45 * life.withers);
  let on = vec2f(place.z * select(petalHalf(place.y, 0.5, 1.0), 1.0, place.w > 0.0) * 0.5, place.y - 0.5) * broad;
  return Leaf(middle + side * on.x + over * on.y, faces, 1.0, vec4f(on, broad, broad));
}

struct Bloom {
  leaf: Leaf,
  petal: vec3f,
  which: f32,
  rise: f32,
  life: Life,
}

struct Stand {
  root: vec3f,
  up: vec3f,
  bend: vec3f,
  top: vec3f,
  axis: vec3f,
  spin: f32,
  seed: f32,
  tall: f32,
  size: f32,
  dot: f32,
  leaves: f32,
  life: Life,
  green: vec3f,
}

fn floretLife(life: Life, share: f32, isSpike: bool) -> Life {
  let order = select(1.0 - share, share, isSpike);
  return Life(smoothstep(0.0, 0.45, order + 1.25 * life.opens - 1.0), smoothstep(0.0, 0.5, 1.6 * life.withers - 0.9 * (1.0 - order)));
}

fn bloomPart(place: vec4f, kind: Wildflower, stand: Stand, eye: vec3f, stemWidth: f32) -> Bloom {
  let axis = noddedAxis(stand.axis, stand.up, stand.spin, stand.life);
  if (place.x == ${f(BLOT_PART)}) {
    let toCamera = normalize(eye - stand.top);
    let side = normalize(cross(stand.up, toCamera));
    return Bloom(Leaf(stand.top + (side * place.z + cross(toCamera, side) * place.y) * stand.dot * 1.25, stand.up, 1.0, vec4f(0.0)), kind.petal.rgb, ${f(BLOT_PART)}, 1.0, stand.life);
  }
  if (place.x == ${f(FLOWER_PART.stem)}) {
    let across = normalize(cross(stand.up, tangentPart(eye - stand.root, stand.up)) + stand.up.yzx * 1e-4);
    return Bloom(Leaf(stemAt(stand.root, stand.up, stand.bend, stand.tall, place.y, stand.spin) + across * 0.5 * place.z * stemWidth * stemThickness(place.y), roundStem(across, stand.up, place.z), 1.0, vec4f(place.z * 0.5 * PI * 0.5 * stemWidth, place.y * stand.tall, max(stand.tall, 0.05), PI * stemWidth)), stand.green, ${f(FLOWER_PART.stem)}, place.y, stand.life);
  }
  if (place.x == ${f(FLOWER_PART.heart)}) {
    let turn = place.z * 2.0 * PI;
    let slope = place.y * 0.5 * PI;
    let crown = kind.heart.a * kind.shape.y * stand.size * smoothstep(0.45, 1.0, stand.life.opens);
    let east = eastOf(axis);
    let outward = (east * cos(turn) + cross(axis, east) * sin(turn)) * cos(slope) + axis * (sin(slope) * 0.7 + 0.16);
    return Bloom(Leaf(stand.top + outward * crown, normalize(outward), 1.0, vec4f(vec2f(cos(turn), sin(turn)) * (1.0 - place.y) * 0.5 * PI * crown, vec2f(PI * crown))), kind.petal.rgb, ${f(FLOWER_PART.heart)}, 1.0, stand.life);
  }
  if (place.x <= ${f(FLOWER_PART.leaf)}) {
    let leaf = flowerLeafOf(place, stand.root, stand.up, stand.bend, stand.tall, stand.spin, stand.seed, stand.leaves, Habit(stand.life, kind.leaf));
    return Bloom(Leaf(leaf.world, leaf.normal, step(0.01, stand.leaves), leaf.sheet), LEAF_GREEN * stand.green, place.x, leaf.rise, stand.life);
  }
  let slots = select(${f(FEWEST_PETALS)}, kind.shape.x, place.w > 0.0);
  let petal = mix(kind.petal.rgb, kind.tip.rgb, smoothstep(0.35, 1.0, place.y)) * (0.86 + 0.28 * fract(stand.seed * 13.7 + place.x * 0.618));
  if (kind.form.y == OPEN_FLOWER) {
    return Bloom(petalOf(place, kind, stand.top, axis, stand.spin, stand.seed, stand.size, slots, stand.life), petal, kind.petal.a, 1.0, stand.life);
  }
  let life = floretLife(stand.life, (place.x + 0.5) / min(kind.shape.x, slots), kind.form.y == SPIKE);
  return Bloom(floretOf(place, kind, stand.top, stand.root, axis, stand.seed, stand.size, slots, eye, life), petal, kind.petal.a, 1.0, life);
}

fn roundStem(across: vec3f, up: vec3f, aside: f32) -> vec3f {
  return normalize(across * aside + cross(across, up) * 0.7);
}

fn bloomSheet(sheet: vec4f, which: f32, seed: f32, isFloret: f32) -> Sheet {
  let whole = flowerSheet(sheet, seed, select(1.0, ${f(FLOWER_BODY.veined)}, which == ${f(PETAL_TEXTURES.indexOf('veined'))}));
  if (isFloret < 0.5 || which < 0.0) {
    return whole;
  }
  let lobe = round(atan2(whole.at.y, whole.at.x) / (0.4 * PI)) * 0.4 * PI;
  return sheetTurned(whole, vec2f(cos(lobe), sin(lobe)), whole.long * vec2f(0.5, 0.45));
}

fn isOffBloom(leaf: vec4f, sheet: Sheet, isFloret: f32, outline: vec2f, habit: Habit) -> bool {
  if (leaf.z >= 0.0 && isFloret > 0.5) {
    return outline.y > 0.5 && isOffFloret(vec2f(leaf.y, leaf.x * 2.0 - 1.0));
  }
  return isOffFlower(leaf.z, sheet, outline.x, 1.0, habit);
}

struct BloomPaint {
  paint: vec3f,
  thin: f32,
}

fn headOf(kind: Wildflower) -> f32 {
  return select(max(kind.shape.y, kind.shape.z * 0.6), kind.shape.y, kind.form.y == OPEN_FLOWER);
}

fn bloomPaint(leaf: vec4f, petal: vec3f, heart: vec3f, isFloret: f32, seen: f32, sheet: Sheet, life: Life, isBack: f32) -> BloomPaint {
  if (leaf.z == ${f(FLOWER_PART.heart)}) {
    return BloomPaint(mix(heart, ${vec3([...FLOWER_BODY.brown])} * 1.6, 0.85 * life.withers) * mix(0.85, 1.3, leaf.x), 0.0);
  }
  if (leaf.z == ${f(BLOT_PART)}) {
    return BloomPaint(mix(heart, petal, smoothstep(0.12, 0.34, length(leaf.xy))), 1.0);
  }
  let textured = petalTexture(u32(leaf.z), petal, leaf.x, leaf.y, leaf.w, seen);
  let floret = vec2f(leaf.y, leaf.x * 2.0 - 1.0);
  let aged = petalInTime(textured, sheet, life, (1.0 - isFloret) * max(isBack, smoothstep(0.2, 0.6, 1.0 - life.opens)));
  return BloomPaint(mix(aged, heart, isFloret * seen * smoothstep(0.32, 0.2, length(floret))), 1.0);
}
`;
