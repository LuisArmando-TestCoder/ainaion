/** @central Passing from one pose to another. `blendedPose` turns every bone from its direction in one pose to its direction in the other, so the bones keep their length on the way. Mixing joint positions instead would shorten the body when the two poses lie far apart, such as standing and swimming. `blendedBodily` does the same as seen from the body, and turns the body whole, so a limb keeps to what its joints allow while the being tips over or turns about. `withWristMoved` carries a wrist to one side of where a blend would take it, and the elbow follows; `withWristsMoved` does so with both. */
import { add, cross, dot, length, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { JOINTS, LIMB, PARENT, SIDES, type BodyPose, type Joint, type Side } from './anatomy.ts';
import { frameOf, orthogonalTo, toLocal, toWorld, type Frame } from './frames.ts';
import { solveTwoBone } from './two-bone.ts';

const PARALLEL = 1e-9;

export function turnedBone(from: Vec3, to: Vec3, share: number): Vec3 {
  const hinge = cross(from, to);
  const sine = length(hinge);
  if (sine < PARALLEL) return mix(from, to, share);
  const turned = rotateAround(from, scale(hinge, 1 / sine), Math.atan2(sine, dot(from, to)) * share);
  return scale(turned, 1 + (length(to) / length(from) - 1) * share);
}

export function blendedPose(from: BodyPose, to: BodyPose, share: number): BodyPose {
  if (share <= 0) return from;
  if (share >= 1) return to;
  const pose = {} as Record<Joint, Vec3>;
  JOINTS.forEach((joint) => {
    const parent = PARENT[joint];
    const bone = (whole: BodyPose): Vec3 => sub(whole[joint], whole[parent!]);
    pose[joint] = parent === null ? mix(from[joint], to[joint], share) : add(pose[parent], turnedBone(bone(from), bone(to), share));
  });
  return pose;
}

export function blendedBodily(from: BodyPose, to: BodyPose, share: number): BodyPose {
  if (share <= 0) return from;
  if (share >= 1) return to;
  const [before, after] = [frameOf(from, 'pelvis'), frameOf(to, 'pelvis')];
  const seenFrom = (pose: BodyPose, frame: Frame): BodyPose => Object.fromEntries(JOINTS.map((joint) => [joint, toLocal(frame, sub(pose[joint], pose.pelvis))])) as BodyPose;
  const right = normalize(turnedBone(before.right, after.right, share));
  const up = normalize(orthogonalTo(turnedBone(before.up, after.up, share), right));
  const between: Frame = { right, up, forward: cross(right, up) };
  const local = blendedPose(seenFrom(from, before), seenFrom(to, after), share);
  const pelvis = mix(from.pelvis, to.pelvis, share);
  return Object.fromEntries(JOINTS.map((joint) => [joint, add(pelvis, toWorld(between, local[joint]))])) as BodyPose;
}

export function withWristMoved(pose: BodyPose, side: Side, by: Vec3): BodyPose {
  const [shoulder, elbow, wrist] = [pose[`shoulder${side}`], pose[`elbow${side}`], pose[`wrist${side}`]];
  const arm = solveTwoBone(shoulder, add(wrist, by), LIMB.upperArm, LIMB.forearm, sub(elbow, shoulder));
  return { ...pose, [`elbow${side}`]: arm.middle, [`wrist${side}`]: arm.end, [`hand${side}`]: add(arm.end, sub(pose[`hand${side}`], wrist)) };
}

export const withWristsMoved = (pose: BodyPose, by: Vec3): BodyPose => SIDES.reduce((moved, side) => withWristMoved(moved, side, by), pose);
