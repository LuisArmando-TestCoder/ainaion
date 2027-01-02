/** @central The one law of every round wave on water. Measured from the middle it spreads from, a wave grows thicker as its distance does and lower as one over it. Both are softened within `middle`, the size of whatever broke the water, so the middle is a low round swell and never a spike. Where a wave is a `reaches`th of its first height nobody can see it, and it has already sunk smoothly to nothing. A ring, the push and the swell of a hull, the waves of a fall and a painted drop all ask this law, and say only how large their middle is and how many crests they have. */
import { f } from '../math/wgsl-values.ts';

export const RING_LAW = { reaches: 11, sinksFrom: 0.45 } as const;

export const ringSoftly = (distance: number, middle: number): number => Math.hypot(distance, middle);

export function ringHeight(distance: number, middle: number): number {
  const reached = ringSoftly(distance, middle) / (middle * RING_LAW.reaches);
  const left = Math.min(Math.max((1 - reached) / (1 - RING_LAW.sinksFrom), 0), 1);
  return (middle / ringSoftly(distance, middle)) * left * left * (3 - 2 * left);
}

export const ringSeconds = (middle: number, metresPerSecond: number): number => (middle * RING_LAW.reaches) / metresPerSecond;

export const RING_WAVES_WGSL = `
fn ringSoftly(distance: f32, middle: f32) -> f32 {
  return sqrt(distance * distance + middle * middle);
}

fn ringHeight(distance: f32, middle: f32) -> f32 {
  let soft = ringSoftly(distance, middle);
  return middle / soft * (1.0 - smoothstep(${f(RING_LAW.sinksFrom)}, 1.0, soft / (middle * ${f(RING_LAW.reaches)})));
}

fn ringsPassed(distance: f32, middle: f32) -> f32 {
  return asinh(distance / middle);
}
`;
