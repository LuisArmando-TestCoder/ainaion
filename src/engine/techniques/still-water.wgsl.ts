/** @central How still water looks, whatever holds it: a sea, a lake, a pool or a finger of water over salt. It is told only how deep the water is and how steeply the eye looks in, never where it lies or what stands around it, so two waters that meet run into each other where their depths do. `wetShare` wets a shore by degrees, `throughWater` lets the bed drown in the colour of the water with every metre, and `mirrorShare` is how much of the world above is seen instead. Thin water over a pale bed may mirror more than physics gives it; from `thickens` on it mirrors as deep water does, so whoever wades there is seen down to the feet. A water that has only one way to mirror names the same share twice. Each water of the worlds is one line of STILL_WATERS. */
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
} as const satisfies Record<string, StillWater>;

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

fn wetShare(water: StillWater, depth: f32) -> f32 {
  return smoothstep(0.0, water.wetsBy, depth);
}

fn mirrorShare(water: StillWater, depth: f32, facing: f32) -> f32 {
  let kind = mix(water.thin, water.thick, smoothstep(water.thickens.x, water.thickens.y, depth));
  return kind.x + (1.0 - kind.x) * pow(max(1.0 - facing, 0.0), kind.y);
}

fn throughWater(water: StillWater, bed: vec3f, column: f32, depth: f32, daylight: vec3f) -> vec3f {
  let kept = exp(-column * water.absorbs);
  return bed * kept + mix(water.shallow, water.deep, smoothstep(water.deepens.x, water.deepens.y, depth)) * daylight * (1.0 - kept);
}
`;
