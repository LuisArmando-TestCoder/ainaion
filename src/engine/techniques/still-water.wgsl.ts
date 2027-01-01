/** @central How still water looks, whatever holds it: a sea, a lake, a pool or a finger of water over salt. It is told only how deep the water is and how steeply the eye looks in, never where it lies or what stands around it, so two waters that meet run into each other where their depths do. `wetShare` wets a shore by degrees, `throughWater` lets the bed drown in the colour of the water with every metre, and `mirrorShare` is how much of the world above is seen instead. Thin water over a pale bed may mirror more than physics gives it; from `thickens` on it mirrors as deep water does, so whoever wades there is seen down to the feet. A water that has only one way to mirror names the same share twice. What the waves too fine for a pixel do to the light is told as `rough`, the slope they have lost (water-skin.wgsl.ts): `glancingShare` mirrors less at a slant over rough water (Bruneton 2010), and `sunOnWater` spreads the glitter of the sun over as wide a path as those slopes throw it (Cox and Munk 1954). Each water of the worlds is one line of STILL_WATERS, and the types refuse a line without a skin of the same name in WATER_SKINS. No water is clean everywhere: where it is shallow and drags hard on its bed, `murkOf` says how much fine silt it lifts, and `clouded` is the same water with that silt in it, so it hides its bed sooner and takes the colour of earth. Still or deep water stays clear. */
import type { WATER_SKINS } from '../mappings/textures/index.ts';
import type { Vec3 } from '../math/vec3.ts';
import { f, pair, vec3 } from '../math/wgsl-values.ts';

export interface MirrorOfWater {
  readonly least: number;
  readonly by: number;
}

export interface StillWater {
  readonly absorbs: Vec3;
  readonly shallow: Vec3;
  readonly deep: Vec3;
  readonly deepens: readonly [number, number];
  readonly wetsBy: number;
  readonly thin: MirrorOfWater;
  readonly thick: MirrorOfWater;
  readonly thickens: readonly [number, number];
}

export const SUN_ON_WATER = { disc: 0.0009, slantest: 0.2, facesEye: 0.04, gain: 0.4 } as const;

export const MURK = { silt: [0.23, 0.18, 0.11], absorbs: [1.5, 1.9, 2.6], settlesWithin: 1.1, hides: 2.2, drifts: { metres: 3.4, perSecond: 0.05 } } as const;

const OPEN: MirrorOfWater = { least: 0.02, by: 5 };
const SALT: MirrorOfWater = { least: 0.7, by: 2 };
const POOL: MirrorOfWater = { least: 0.05, by: 5 };
const CAVE_FILM: MirrorOfWater = { least: 0.3, by: 3 };
const CAVE = { absorbs: [0.9, 0.45, 0.38], shallow: [0.035, 0.035, 0.035], deep: [0.035, 0.035, 0.035], deepens: [0, 1], wetsBy: 0.01, thickens: [0, 1] } as const;

export const STILL_WATERS = {
  sea: { absorbs: [0.42, 0.11, 0.07], shallow: [0.04, 0.26, 0.24], deep: [0.012, 0.075, 0.105], deepens: [0, 2.5], wetsBy: 0.07, thin: OPEN, thick: OPEN, thickens: [0, 1] },
  salt: { absorbs: [0.42, 0.11, 0.07], shallow: [0.04, 0.26, 0.24], deep: [0.012, 0.075, 0.105], deepens: [0, 2.5], wetsBy: 0.012, thin: SALT, thick: SALT, thickens: [0, 1] },
  salar: { absorbs: [3.4, 2.7, 2.9], shallow: [0.05, 0.16, 0.13], deep: [0.008, 0.052, 0.06], deepens: [0.1, 1.3], wetsBy: 0.012, thin: { least: 0.979, by: 2 }, thick: { least: 0.19, by: 5 }, thickens: [0.04, 0.3] },
  lagoon: { absorbs: [0.75, 0.13, 0.1], shallow: [0.1, 0.46, 0.45], deep: [0.03, 0.24, 0.28], deepens: [0, 3], wetsBy: 0.03, thin: POOL, thick: POOL, thickens: [0, 1] },
  cavePool: { ...CAVE, thin: POOL, thick: POOL },
  caveFilm: { ...CAVE, thin: CAVE_FILM, thick: CAVE_FILM },
} as const satisfies Partial<Record<keyof typeof WATER_SKINS, StillWater>>;

const mirror = ({ least, by }: MirrorOfWater): string => pair([least, by]);

export const stillWater = (water: StillWater): string => `StillWater(${vec3([...water.absorbs])}, ${vec3([...water.shallow])}, ${vec3([...water.deep])}, ${pair(water.deepens)}, ${mirror(water.thin)}, ${mirror(water.thick)}, ${pair(water.thickens)}, ${f(water.wetsBy)})`;

export const STILL_WATER_WGSL = `
struct StillWater {
  absorbs: vec3f,
  shallow: vec3f,
  deep: vec3f,
  deepens: vec2f,
  thin: vec2f,
  thick: vec2f,
  thickens: vec2f,
  wetsBy: f32,
}

fn murkOf(churn: f32, depth: f32) -> f32 {
  return clamp(churn, 0.0, 1.0) * exp(-max(depth, 0.0) / ${f(MURK.settlesWithin)});
}

fn clouded(water: StillWater, murk: f32) -> StillWater {
  var silted = water;
  silted.absorbs += murk * ${vec3([...MURK.absorbs])};
  silted.shallow = mix(water.shallow, ${vec3([...MURK.silt])}, murk);
  silted.deep = mix(water.deep, ${vec3([...MURK.silt])}, murk);
  return silted;
}

fn wetShare(water: StillWater, depth: f32) -> f32 {
  return smoothstep(0.0, water.wetsBy, depth);
}

fn glancingShare(facing: f32, by: f32, rough: f32) -> f32 {
  let spread = sqrt(rough);
  return pow(max(1.0 - facing, 0.0), by * exp(-2.69 * spread)) / (1.0 + 22.7 * spread * sqrt(spread));
}

fn mirrorShare(water: StillWater, depth: f32, facing: f32, rough: f32) -> f32 {
  let kind = mix(water.thin, water.thick, smoothstep(water.thickens.x, water.thickens.y, depth));
  return kind.x + (1.0 - kind.x) * glancingShare(facing, kind.y, rough);
}

fn sunOnWater(n: vec3f, toEye: vec3f, sun: vec3f, rough: f32) -> f32 {
  let between = normalize(toEye + sun);
  let lean = clamp(dot(n, between), 1e-3, 1.0);
  let spread = ${f(SUN_ON_WATER.disc)} + rough;
  let steep = (1.0 / (lean * lean) - 1.0) / (2.0 * spread);
  return ${f(SUN_ON_WATER.gain)} * exp(-steep) / (8.0 * ${f(Math.PI)} * spread * lean * lean * lean * lean * max(dot(n, toEye), ${f(SUN_ON_WATER.slantest)}));
}

fn turnedToEye(n: vec3f, toEye: vec3f) -> vec3f {
  return normalize(n + toEye * max(${f(SUN_ON_WATER.facesEye)} - dot(n, toEye), 0.0));
}

fn throughWater(water: StillWater, bed: vec3f, column: f32, depth: f32, daylight: vec3f) -> vec3f {
  let kept = exp(-column * water.absorbs);
  return bed * kept + mix(water.shallow, water.deep, smoothstep(water.deepens.x, water.deepens.y, depth)) * daylight * (1.0 - kept);
}
`;
