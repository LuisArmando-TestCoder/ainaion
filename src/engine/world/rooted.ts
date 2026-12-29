/** @central How whatever grows holds on to the ground. A tress of combed grass heaps up, but the ground under it does not, so only what is above the foot of a blade may rise: `rootedLift` is how far a spot of a blade is moved up, from the foot, which is always a little way inside the ground, to the tip, which goes up with the whole heap. `packedSlope` keeps the slope that something wide stands on in one number. `rootsReach` says how deep a foot goes: deeper the steeper the ground is and the farther it stands from the spot that was measured, since the ground may round away in between. Each rule is written in numbers and, in ROOTED_WGSL, for the shaders. */

export const ROOTED = { sinks: 0.02, rounds: 0.15, steepest: 4, steps: 2048 } as const;

export type Slope = readonly [number, number];

const f = (value: number): string => value.toFixed(5);
const { sinks, rounds, steepest, steps } = ROOTED;

const stepOf = (slope: number): number => Math.round((Math.max(-1, Math.min(1, slope / steepest)) * 0.5 + 0.5) * (steps - 2));
const slopeAt = (step: number): number => ((step / (steps - 2)) * 2 - 1) * steepest;

export const packedSlope = ([x, z]: Slope): number => stepOf(x) * steps + stepOf(z);
export const slopeIn = (packed: number): Slope => [slopeAt(Math.floor(packed / steps)), slopeAt(packed % steps)];

export const rootedLift = (level: number, heap: number, deep: number): number => heap * level * (2 - level) - deep * (1 - level);
export const rootsReach = (steep: number, aside: number): number => sinks + (steep + rounds) * aside;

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
