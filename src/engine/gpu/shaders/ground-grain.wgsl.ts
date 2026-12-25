/** @central How fine the grains and the glints of the ground are cut. Every grain is a little cube with a look of its own, and a cube that covers many pixels shows as a hard block, most of all when a low sun rakes the ground. So the cubes are cut to the size of a pixel, wherever the eye is: each size is twice the one before, and two neighbouring sizes fade into each other. `grainCut` is the same rule as the shader's `grainCutAt`. */
import { f } from './wgsl-values.ts';

export interface GrainSize {
  readonly pixels: number;
  readonly smallest: number;
  readonly largest: number;
}

export const GROUND_GRAIN = {
  grain: { pixels: 1, smallest: 1 / 2048, largest: 1 / 90 },
  glint: { pixels: 2, smallest: 1 / 2048, largest: 1 / 63 },
} as const satisfies Record<string, GrainSize>;

export interface GrainCut {
  readonly fine: number;
  readonly coarseShare: number;
}

export function grainCut({ pixels, smallest, largest }: GrainSize, metresPerPixel: number): GrainCut {
  const size = Math.log2(Math.min(largest, Math.max(smallest, metresPerPixel * pixels)));
  return { fine: 2 ** Math.floor(size), coarseShare: size - Math.floor(size) };
}

const sizeWgsl = ({ pixels, smallest, largest }: GrainSize): string => `vec3f(${f(pixels)}, ${smallest.toFixed(8)}, ${largest.toFixed(8)})`;

export const GROUND_GRAIN_WGSL = `
const GRAIN = ${sizeWgsl(GROUND_GRAIN.grain)};
const GLINT = ${sizeWgsl(GROUND_GRAIN.glint)};

struct GrainCut {
  fine: f32,
  coarseShare: f32,
}

fn grainCutAt(size: vec3f, metresPerPixel: f32) -> GrainCut {
  let cut = log2(clamp(metresPerPixel * size.x, size.y, size.z));
  return GrainCut(exp2(floor(cut)), fract(cut));
}

fn grainNormalAt(p: vec3f, metresPerPixel: f32) -> vec3f {
  let cut = grainCutAt(GRAIN, metresPerPixel);
  return mix(randomUnit(vec3i(floor(p / cut.fine)), 21u), randomUnit(vec3i(floor(p / (2.0 * cut.fine))), 21u), cut.coarseShare);
}

fn glintIn(cell: vec3i, halfway: vec3f) -> f32 {
  return smoothstep(0.9975, 1.0, dot(randomUnit(cell, 33u), halfway));
}

fn glintAt(p: vec3f, halfway: vec3f, metresPerPixel: f32) -> f32 {
  let cut = grainCutAt(GLINT, metresPerPixel);
  return mix(glintIn(vec3i(floor(p / cut.fine)), halfway), glintIn(vec3i(floor(p / (2.0 * cut.fine))), halfway), cut.coarseShare);
}
`;
