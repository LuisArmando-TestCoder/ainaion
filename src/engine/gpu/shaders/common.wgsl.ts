import { WORLD_WGSL } from '../../world/world.wgsl.ts';
import { FRAME } from '../frame-layout.ts';

export const GRID_SIZE = 640;
export const GRID_POWER = 2.2;
export const GRID_EXTENT = 2600;
export const GRID_SNAP = 4;

export function commonWgsl(seed: number): string {
  return `
${FRAME.wgsl}
${WORLD_WGSL}
const SEED: u32 = ${seed >>> 0}u;
const GRID_SIZE: u32 = ${GRID_SIZE}u;
const GRID_POWER: f32 = ${GRID_POWER};
const SUN_COLOR = vec3f(1.0, 0.94, 0.84);

fn gridAxis(i: u32) -> f32 {
  let t = f32(i) / f32(GRID_SIZE - 1u) * 2.0 - 1.0;
  return sign(t) * pow(abs(t), GRID_POWER);
}

fn gridPoint(index: u32, grid: vec4f) -> vec2f {
  return grid.xy + vec2f(gridAxis(index % GRID_SIZE), gridAxis(index / GRID_SIZE)) * grid.z;
}

fn horizonFade(distance: f32) -> f32 {
  return exp(-distance * 0.00035) * (1.0 - smoothstep(900.0, 2500.0, distance));
}

fn tonemap(color: vec3f) -> vec3f {
  let mapped = clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
  return pow(mapped, vec3f(1.0 / 2.2));
}

fn grain(pixel: vec2f, frameIndex: f32) -> f32 {
  let h = hash2(vec2i(pixel), u32(frameIndex));
  return (f32(h) / 4294967295.0 - 0.5) * 0.018;
}
`;
}
