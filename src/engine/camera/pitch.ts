/** @central How the view turns up and down round the being. Over land it turns without end: up, over the top, down the other side and under. Seen from space the planet itself is the stop, at the same height on either side. Angles are measured from overhead, so that both sides are alike. */
import { add, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { wrapped } from '../math/angle.ts';
import type { CameraProfile } from './profiles.ts';

const OVERHEAD = Math.PI / 2;
export const PITCH_TURNING = { endless: Math.PI - 0.1, upright: 1.4, rightsPerSecond: 4 } as const;

export interface PitchReach {
  readonly overhead: number;
  readonly swing: number;
}

const within = (angle: number, most: number): number => Math.max(-most, Math.min(most, angle));

export function pitchReach(profile: CameraProfile): PitchReach {
  return { overhead: OVERHEAD - profile.pitch, swing: OVERHEAD - profile.lowest };
}

function kept(fromOverhead: number, swing: number): number {
  return swing >= PITCH_TURNING.endless ? fromOverhead : within(fromOverhead, swing);
}

export function levelOf(pitchOffset: number, profile: CameraProfile): number {
  const { overhead, swing } = pitchReach(profile);
  return wrapped(kept(wrapped(pitchOffset - overhead), swing) + OVERHEAD);
}

export function turnedPitch(pitch: number, by: number, { overhead, swing }: PitchReach): number {
  if (by === 0) return pitch;
  return wrapped(kept(kept(wrapped(pitch - overhead), swing) + by, swing) + overhead);
}

export function rightedPitch(pitch: number, { overhead }: PitchReach, seconds: number): number {
  const level = wrapped(pitch - overhead + OVERHEAD);
  const past = level - within(level, PITCH_TURNING.upright);
  return past === 0 ? pitch : wrapped(pitch - past * (1 - Math.exp(-PITCH_TURNING.rightsPerSecond * seconds)));
}

export function elevationOf(level: number): number {
  return Math.asin(Math.sin(level));
}

const LEAST_HEADING = 0.1;

export function headingOf(looking: Vec3, top: Vec3, up: Vec3): Vec3 {
  const forward = normalize(looking);
  const heading = sub(scale(forward, dot(top, up)), scale(top, dot(forward, up)));
  return Math.hypot(...heading) < LEAST_HEADING ? forward : normalize(heading);
}

export function topOver(level: number, back: Vec3, up: Vec3): Vec3 {
  return add(scale(up, Math.cos(level)), scale(back, -Math.sin(level)));
}
