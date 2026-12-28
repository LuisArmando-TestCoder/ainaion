/** @central The shape and the paint of one little flower, for every place that grows them: the meadows and wild grounds of a planet, the rift and its caves. A shader hands over the kinds it can grow and gets KINDS of them. `bloomPart` puts one corner of a mesh of wildflower-mesh.ts where the stem, heart, petal, floret or blot of a standing flower has it, and `bloomPaint` colours it. Light is left to the place. `revealedShare` lets fewer flowers show the farther they are. */
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { BLOT_PART } from '../../mesh/wildflower-mesh.ts';
import { linearOf } from '../../world/colour.ts';
import { FEWEST_PETALS, FLOWER_FORMS, type FlowerField, PETAL_TEXTURES, type Wildflower } from '../../world/wildflowers.ts';
import { f } from './wgsl-values.ts';

const vec4 = (values: readonly number[]): string => `vec4f(${values.map(f).join(', ')})`;
const paint = (hex: string, last: number): string => vec4([...linearOf(hex), last]);

const kindWgsl = ({ petals, long, wide, widestAt, cup, form, stem, petal, texture, tip, layers, heart, heartShare }: Wildflower): string =>
  `Wildflower(${vec4([petals, long, wide, widestAt])}, ${vec4([cup, FLOWER_FORMS.indexOf(form), ...stem])}, ${paint(petal, PETAL_TEXTURES.indexOf(texture))}, ${paint(tip, layers)}, ${paint(heart, heartShare)})`;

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
}

const KINDS = array<Wildflower, ${kinds.length}>(
  ${kinds.map(kindWgsl).join(',\n  ')}
);
`;

export const FLOWER_SHAPE_WGSL = `
const GOLDEN_ANGLE = 2.39996;
const OPEN_FLOWER = ${f(FLOWER_FORMS.indexOf('open'))};
const SPIKE = ${f(FLOWER_FORMS.indexOf('spike'))};

fn petalTexture(which: u32, base: vec3f, along: f32, aside: f32, seed: f32, seen: f32) -> vec3f {
  let silk = 0.94 + 0.06 * sin(aside * 34.0 + seed * 40.0) * seen;
  var paint = base * silk * mix(0.72, 1.06, smoothstep(0.0, 0.75, along));
  if (which == ${PETAL_TEXTURES.indexOf('veined')}u) {
    let fan = aside / max(0.25 + 0.75 * along, 0.2);
    let vein = smoothstep(0.24, 0.05, abs(fract(fan * 3.0 + 0.5) - 0.5)) * (1.0 - smoothstep(0.55, 1.0, along));
    paint *= 1.0 - 0.42 * vein * seen;
  } else if (which == ${PETAL_TEXTURES.indexOf('speckled')}u) {
    let spot = vec2f(along * 9.0, aside * 5.0);
    let chance = fract(sin(dot(floor(spot), vec2f(12.9898, 78.233)) + seed * 50.0) * 43758.5453);
    let dot = 1.0 - smoothstep(0.16, 0.36, length(fract(spot) - 0.5));
    paint *= 1.0 - 0.6 * dot * step(0.45, chance) * (1.0 - smoothstep(0.45, 0.85, along)) * seen;
  } else if (which == ${PETAL_TEXTURES.indexOf('ringed')}u) {
    paint *= 1.0 - 0.55 * smoothstep(0.16, 0.26, along) * (1.0 - smoothstep(0.38, 0.52, along));
  }
  return paint;
}

fn petalWidthAt(along: f32, widest: f32) -> f32 {
  let risen = select(1.0 - 0.5 * (along - widest) / (1.0 - widest), 0.5 * along / widest, along < widest);
  return sqrt(max(sin(PI * select(0.5 + (1.0 - risen), risen, along < widest)), 0.0));
}

struct Leaf {
  world: vec3f,
  normal: vec3f,
  shown: f32,
}

fn petalOf(place: vec4f, kind: Wildflower, top: vec3f, axis: vec3f, spin: f32, seed: f32, size: f32, slots: f32) -> Leaf {
  let across = min(kind.shape.x, slots);
  let ring = floor(place.x / across);
  let slot = place.x - ring * across;
  let shown = step(ring + 0.5, select(1.0, kind.tip.a, place.w > 0.0));
  let chance = fract(sin(vec3f(12.9898, 39.346, 73.156) * (place.x + 1.0) + seed * 78.233) * 43758.5453);
  let angle = spin + (slot + 0.5 * ring + 0.22 * (chance.x - 0.5)) / across * 2.0 * PI;
  let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(axis.y) > 0.9), axis));
  let radial = east * cos(angle) + cross(axis, east) * sin(angle);
  let side = cross(axis, radial);
  let lift = kind.form.x + 0.35 * ring + 0.25 * (chance.y - 0.5);
  let reach = normalize(radial * cos(lift) + axis * sin(lift));
  let long = kind.shape.y * size * shown * (1.0 - 0.22 * ring) * (0.9 + 0.2 * chance.z);
  let wide = kind.shape.z * size * shown * (1.0 - 0.16 * ring) * max(kind.shape.x / slots, 1.0);
  let over = normalize(cross(side, reach));
  let bowl = 0.3 * place.z * place.z * wide - 0.22 * place.y * place.y * long;
  let world = top + reach * place.y * long + side * place.z * petalWidthAt(place.y, kind.shape.w) * 0.5 * wide - over * bowl;
  return Leaf(world, normalize(-over + side * place.z * 0.6 - reach * place.y * 0.3), shown);
}

fn floretOf(place: vec4f, kind: Wildflower, top: vec3f, foot: vec3f, axis: vec3f, seed: f32, size: f32, slots: f32, eye: vec3f) -> Leaf {
  let many = min(kind.shape.x, slots);
  let share = (place.x + 0.5) / many;
  let angle = place.x * GOLDEN_ANGLE + seed * 40.0;
  let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(axis.y) > 0.9), axis));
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
  let broad = kind.shape.y * size * 1.15 * select(1.0, mix(0.55, 1.1, share), isSpike) * sqrt(kind.shape.x / many) * step(place.x + 0.5, many);
  let world = middle + (side * place.z * petalWidthAt(place.y, 0.5) * 0.5 + over * (place.y - 0.5)) * broad;
  return Leaf(world, faces, 1.0);
}

struct Bloom {
  leaf: Leaf,
  petal: vec3f,
  which: f32,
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
}

fn bloomPart(place: vec4f, kind: Wildflower, stand: Stand, eye: vec3f, stemWidth: f32) -> Bloom {
  let axis = stand.axis;
  if (place.x == ${f(BLOT_PART)}) {
    let toCamera = normalize(eye - stand.top);
    let side = normalize(cross(stand.up, toCamera));
    return Bloom(Leaf(stand.top + (side * place.z + cross(toCamera, side) * place.y) * stand.dot * 1.25, stand.up, 1.0), kind.petal.rgb, ${f(BLOT_PART)});
  }
  if (place.x == ${f(FLOWER_PART.stem)}) {
    let across = normalize(cross(stand.up, tangentPart(eye - stand.root, stand.up)) + stand.up.yzx * 1e-4);
    return Bloom(Leaf(stand.root + (stand.up * place.y + stand.bend * place.y * place.y) * stand.tall + across * 0.5 * place.z * stemWidth, stand.up, 1.0), kind.petal.rgb, ${f(FLOWER_PART.stem)});
  }
  if (place.x == ${f(FLOWER_PART.heart)}) {
    let turn = place.z * 2.0 * PI;
    let slope = place.y * 0.5 * PI;
    let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(axis.y) > 0.9), axis));
    let outward = (east * cos(turn) + cross(axis, east) * sin(turn)) * cos(slope) + axis * sin(slope) * 0.7;
    return Bloom(Leaf(stand.top + outward * kind.heart.a * kind.shape.y * stand.size, normalize(outward), 1.0), kind.petal.rgb, ${f(FLOWER_PART.heart)});
  }
  let slots = select(${f(FEWEST_PETALS)}, kind.shape.x, place.w > 0.0);
  let petal = mix(kind.petal.rgb, kind.tip.rgb, smoothstep(0.35, 1.0, place.y)) * (0.86 + 0.28 * fract(stand.seed * 13.7 + place.x * 0.618));
  if (kind.form.y == OPEN_FLOWER) {
    return Bloom(petalOf(place, kind, stand.top, axis, stand.spin, stand.seed, stand.size, slots), petal, kind.petal.a);
  }
  return Bloom(floretOf(place, kind, stand.top, stand.root, axis, stand.seed, stand.size, slots, eye), petal, kind.petal.a);
}

struct BloomPaint {
  paint: vec3f,
  thin: f32,
}

fn headOf(kind: Wildflower) -> f32 {
  return select(max(kind.shape.y, kind.shape.z * 0.6), kind.shape.y, kind.form.y == OPEN_FLOWER);
}

fn bloomPaint(leaf: vec4f, petal: vec3f, heart: vec3f, isFloret: f32, seen: f32) -> BloomPaint {
  if (leaf.z == ${f(FLOWER_PART.heart)}) {
    let grain = vec2f(leaf.y * 26.0, leaf.x * 7.0);
    return BloomPaint(heart * (1.0 - 0.35 * seen * step(0.3, length(fract(grain) - 0.5))) * mix(0.6, 1.15, leaf.x), 0.2);
  }
  if (leaf.z == ${f(BLOT_PART)}) {
    return BloomPaint(mix(heart, petal, smoothstep(0.12, 0.34, length(leaf.xy))), 1.0);
  }
  let textured = petalTexture(u32(leaf.z), petal, leaf.x, leaf.y, leaf.w, seen);
  let floret = vec2f(leaf.x * 2.0 - 1.0, leaf.y);
  let lobes = 0.8 + 0.2 * cos(5.0 * atan2(floret.y, floret.x));
  let rimmed = mix(textured, textured * mix(0.55, 1.0, smoothstep(0.95, 0.75, length(floret) / lobes)), isFloret * seen);
  return BloomPaint(mix(rimmed, heart, isFloret * seen * smoothstep(0.32, 0.2, length(floret))), 1.0);
}
`;
