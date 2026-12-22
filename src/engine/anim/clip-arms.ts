/** @central Reads the arm swing out of the model's own walk and run clips: for a place in the stride and an effort between walking and running, the directions the upper arm, forearm and hand point, in the body's frame. */
import { normalize, type Vec3 } from '../math/vec3.ts';
import { GAIT_CLIPS, GAIT_CLIP_SAMPLES } from './gait-clips.ts';

export type ArmBone = keyof typeof GAIT_CLIPS.walk;
export type ArmSide = 'L' | 'R';
type Clip = keyof typeof GAIT_CLIPS;

const mixed = (a: Vec3, b: Vec3, share: number): Vec3 => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];

function rounded(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const through = (axis: 0 | 1 | 2): number =>
    0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * t + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t * t * t);
  return [through(0), through(1), through(2)];
}

function clipDirection(clip: Clip, bone: ArmBone, side: ArmSide, phase: number): Vec3 {
  const cycle = GAIT_CLIPS[clip][bone][side] as readonly Vec3[];
  const at = (phase - Math.floor(phase)) * GAIT_CLIP_SAMPLES;
  const sample = (offset: number): Vec3 => cycle[(Math.floor(at) + offset + GAIT_CLIP_SAMPLES) % GAIT_CLIP_SAMPLES]!;
  return rounded(sample(-1), sample(0), sample(1), sample(2), at - Math.floor(at));
}

export function clipArmDirection(bone: ArmBone, side: ArmSide, phase: number, running: number): Vec3 {
  return normalize(mixed(clipDirection('walk', bone, side, phase), clipDirection('run', bone, side, phase), Math.min(1, Math.max(0, running))));
}

export function towardClip(procedural: Vec3, clip: Vec3, share: number): Vec3 {
  return normalize(mixed(normalize(procedural), clip, share));
}
