/** @central How whatever grows holds on to the ground. A tress of combed grass heaps up, but the ground under it does not, so only what is above the foot of a blade may rise: `rootedLift` is how far a spot of a blade is moved up, from the foot, which is always a little way inside the ground, to the tip, which goes up with the whole heap. The blades of a tuft stand spread around its middle, so a tuft knows the slope it stands on, packed into one number by `packedSlope`, and `spreadOf` puts each foot where that slope is. `rootsReach` says how deep a foot goes: deeper the steeper the ground is and the farther it stands from the spot that was measured, since the ground may round away in between. Each rule is written in numbers and, in ROOTED_WGSL, for the shaders. */
import type { Vec3 } from '../math/vec3.ts';

export const ROOTED = { sinks: 0.02, sinksAside: 0.7, rounds: 0.15, steepest: 4, steps: 2048 } as const;
export const TUFT_SPREAD = { metres: 0.28, turns: 2.4, golden: 0.618, scatters: 61.7 } as const;

export type Slope = readonly [number, number];

const f = (value: number): string => value.toFixed(5);
const { sinks, sinksAside, rounds, steepest, steps } = ROOTED;
const fract = (value: number): number => value - Math.floor(value);

export function slopeOf(a: Vec3, b: Vec3, c: Vec3): Slope {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [cx, cy, cz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const square = bx * cz - bz * cx;
  return square === 0 ? [0, 0] : [(by * cz - cy * bz) / square, (bx * cy - cx * by) / square];
}

const stepOf = (slope: number): number => Math.round((Math.max(-1, Math.min(1, slope / steepest)) * 0.5 + 0.5) * (steps - 2));
const slopeAt = (step: number): number => ((step / (steps - 2)) * 2 - 1) * steepest;

export const packedSlope = ([x, z]: Slope): number => stepOf(x) * steps + stepOf(z);
export const slopeIn = (packed: number): Slope => [slopeAt(Math.floor(packed / steps)), slopeAt(packed % steps)];

export const rootedLift = (level: number, heap: number, deep: number): number => heap * level * (2 - level) - deep * (1 - level);
export const rootsReach = (steep: number, aside: number): number => sinks + (steep + rounds) * aside;

export function spreadOf(seed: number, blade: number): Slope {
  const turn = fract(seed * TUFT_SPREAD.scatters) * 2 * Math.PI + blade * TUFT_SPREAD.turns;
  const away = TUFT_SPREAD.metres * Math.sqrt(fract(seed + blade * TUFT_SPREAD.golden));
  return [Math.cos(turn) * away, Math.sin(turn) * away];
}

export function footOf(at: Vec3, packed: number, seed: number, blade: number): Vec3 {
  const [slope, aside] = [slopeIn(packed), spreadOf(seed, blade)];
  const deep = rootsReach(Math.hypot(...slope), Math.hypot(...aside) * sinksAside);
  return [at[0] + aside[0], at[1] + slope[0] * aside[0] + slope[1] * aside[1] + rootedLift(0, 0, deep), at[2] + aside[1]];
}

export const ROOTED_WGSL = `
fn rootedLift(level: f32, heap: f32, deep: f32) -> f32 {
  return heap * level * (2.0 - level) - deep * (1.0 - level);
}

fn rootsReach(steep: f32, aside: f32) -> f32 {
  return ${f(sinks)} + (steep + ${f(rounds)}) * aside;
}

fn steepnessOf(ground: vec3f, up: vec3f) -> f32 {
  let level = max(dot(ground, up), ${f(1 / Math.hypot(1, steepest))});
  return sqrt(max(1.0 - level * level, 0.0)) / level;
}
`;

export const SLOPE_WGSL = `
fn slopeIn(packed: f32) -> vec2f {
  let first = floor(packed / ${f(steps)});
  return (vec2f(first, packed - first * ${f(steps)}) / ${f(steps - 2)} * 2.0 - 1.0) * ${f(steepest)};
}
`;

export const TUFT_SPREAD_WGSL = `
${SLOPE_WGSL}
fn bladeTurn(seed: f32, blade: f32) -> f32 {
  return fract(seed * ${f(TUFT_SPREAD.scatters)}) * ${f(2 * Math.PI)} + blade * ${f(TUFT_SPREAD.turns)};
}

fn bladeOwn(seed: f32, blade: f32) -> f32 {
  return fract(seed + blade * ${f(TUFT_SPREAD.golden)});
}

fn spreadOf(way: vec3f, own: f32) -> vec3f {
  return way * ${f(TUFT_SPREAD.metres)} * sqrt(own);
}
`;
