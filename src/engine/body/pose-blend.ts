/** @central Passing from one pose to another. `blendedPose` turns every bone from its direction in one pose to its direction in the other, so the bones keep their length on the way. Mixing joint positions instead would shorten the body when the two poses lie far apart, such as standing and swimming. */
import { add, cross, dot, length, mix, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { JOINTS, PARENT, type BodyPose, type Joint } from './anatomy.ts';

const PARALLEL = 1e-9;

function turnedBone(from: Vec3, to: Vec3, share: number): Vec3 {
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
