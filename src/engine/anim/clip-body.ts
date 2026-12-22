/** @central Plays the model's own walk and run clips on the whole body: for a place in the stride and an effort between walking and running, where every joint is, in the body's frame with the ground at height zero and the hips' average place at the origin. */
import type { BodyPose, Joint } from '../body/anatomy.ts';
import type { Vec3 } from '../math/vec3.ts';
import { GAIT_CLIP_BODIES, GAIT_CLIP_SAMPLES } from './gait-clips.ts';

type Clip = keyof typeof GAIT_CLIP_BODIES;

const JOINTS = Object.keys(GAIT_CLIP_BODIES.walk) as Joint[];

function rounded(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const through = (axis: 0 | 1 | 2): number =>
    0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * t + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t * t * t);
  return [through(0), through(1), through(2)];
}

function clipJoint(clip: Clip, joint: Joint, phase: number): Vec3 {
  const cycle = GAIT_CLIP_BODIES[clip][joint] as readonly Vec3[];
  const at = (phase - Math.floor(phase)) * GAIT_CLIP_SAMPLES;
  const sample = (offset: number): Vec3 => cycle[(Math.floor(at) + offset + GAIT_CLIP_SAMPLES) % GAIT_CLIP_SAMPLES]!;
  return rounded(sample(-1), sample(0), sample(1), sample(2), at - Math.floor(at));
}

export function clipBodyAt(phase: number, running: number): BodyPose {
  const run = Math.min(1, Math.max(0, running));
  const between = (joint: Joint): Vec3 => {
    const [walking, ran] = [clipJoint('walk', joint, phase), clipJoint('run', joint, phase)];
    return [walking[0] + (ran[0] - walking[0]) * run, walking[1] + (ran[1] - walking[1]) * run, walking[2] + (ran[2] - walking[2]) * run];
  };
  return Object.fromEntries(JOINTS.map((joint) => [joint, between(joint)])) as unknown as BodyPose;
}
