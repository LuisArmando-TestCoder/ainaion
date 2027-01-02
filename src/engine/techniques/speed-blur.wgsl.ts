/** @central The streaks of speed. While the shutter is open the land slides across the picture, and it is drawn out along the way it slid. It comes only as the eyes themselves travel fast, never from a turn of the head or a walk, and it leaves alone whatever stands close, for the wing and the body travel along with the eyes. `speedStreaks` says how much of the slide between two frames the shutter sees; `sweepStreaks` says the same for a body that is thrown about on a great being, where slower eyes are enough, and `rideStreaks` for a rider on a hoverboard, whose streaks grow longer with the speed by as much as the person asks for, down to none. */
import { f } from '../math/wgsl-values.ts';
import { smoothstep } from '../math/smoothstep.ts';

export const SPEED_BLUR = { shutterSeconds: 0.016, comes: [11, 30], sweeps: [2, 9], travelsAlong: [6, 16], longest: 0.045, taps: 8, mostFrames: 2, rides: { comes: [4, 14], shutterSeconds: 0.07, mostFrames: 5, longest: 0.11 } } as const;

const B = SPEED_BLUR;

export function speedStreaks(metresPerSecond: number, secondsPerFrame: number): number {
  if (secondsPerFrame <= 0) return 0;
  return smoothstep(...B.comes, metresPerSecond) * Math.min(B.shutterSeconds / secondsPerFrame, B.mostFrames);
}

export function sweepStreaks(metresPerSecond: number, secondsPerFrame: number): number {
  if (secondsPerFrame <= 0) return 0;
  return smoothstep(...B.sweeps, metresPerSecond) * Math.min(B.shutterSeconds / secondsPerFrame, B.mostFrames);
}

export interface Streaks {
  readonly share: number;
  readonly longest: number;
}

export function rideStreaks(metresPerSecond: number, secondsPerFrame: number, riding: number): Streaks {
  if (secondsPerFrame <= 0 || riding <= 0) return { share: 0, longest: B.longest };
  const share = riding * smoothstep(...B.rides.comes, metresPerSecond);
  return { share: share * Math.min(B.rides.shutterSeconds / secondsPerFrame, B.rides.mostFrames), longest: B.longest + (B.rides.longest - B.longest) * share };
}

export const SPEED_BLUR_WGSL = `
fn slidesPast(metres: f32) -> f32 {
  return smoothstep(${f(B.travelsAlong[0])}, ${f(B.travelsAlong[1])}, metres);
}

fn streakOf(slid: vec2f, share: f32, metres: f32, longest: f32) -> vec2f {
  let streak = slid * share * slidesPast(metres);
  return streak * min(1.0, longest / max(length(streak), 1e-6));
}
`;
