/** @central The streaks of speed. While the shutter is open the land slides across the picture, and it is drawn out along the way it slid. It comes only as the eyes themselves travel fast, never from a turn of the head or a walk, and it leaves alone whatever stands close, for the wing and the body travel along with the eyes. `speedStreaks` says how much of the slide between two frames the shutter sees; `sweepStreaks` says the same for a body that is thrown about on a great being, where slower eyes are enough. */
import { f } from '../math/wgsl-values.ts';
import { smoothstep } from '../math/smoothstep.ts';

export const SPEED_BLUR = { shutterSeconds: 0.016, comes: [11, 30], sweeps: [2, 9], travelsAlong: [6, 16], longest: 0.045, taps: 8, mostFrames: 2 } as const;

const B = SPEED_BLUR;

export function speedStreaks(metresPerSecond: number, secondsPerFrame: number): number {
  if (secondsPerFrame <= 0) return 0;
  return smoothstep(...B.comes, metresPerSecond) * Math.min(B.shutterSeconds / secondsPerFrame, B.mostFrames);
}

export function sweepStreaks(metresPerSecond: number, secondsPerFrame: number): number {
  if (secondsPerFrame <= 0) return 0;
  return smoothstep(...B.sweeps, metresPerSecond) * Math.min(B.shutterSeconds / secondsPerFrame, B.mostFrames);
}

export const SPEED_BLUR_WGSL = `
fn slidesPast(metres: f32) -> f32 {
  return smoothstep(${f(B.travelsAlong[0])}, ${f(B.travelsAlong[1])}, metres);
}

fn streakOf(slid: vec2f, share: f32, metres: f32) -> vec2f {
  let streak = slid * share * slidesPast(metres);
  return streak * min(1.0, ${f(B.longest)} / max(length(streak), 1e-6));
}
`;
