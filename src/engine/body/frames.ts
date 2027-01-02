import { cross, dot, length, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { BodyPose } from './anatomy.ts';

export interface Frame {
  readonly right: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
}

export type FrameName = 'pelvis' | 'chest';

export function orthogonalTo(v: Vec3, axis: Vec3): Vec3 {
  return sub(v, scale(axis, dot(v, axis)));
}

function frameFrom(rightward: Vec3, upward: Vec3): Frame {
  const right = normalize(rightward);
  const up = normalize(orthogonalTo(upward, right));
  return { right, up, forward: cross(right, up) };
}

export function frameOf(pose: BodyPose, name: FrameName): Frame {
  if (name === 'pelvis') return frameFrom(sub(pose.hipR, pose.hipL), sub(pose.belly, mix(pose.hipL, pose.hipR, 0.5)));
  return frameFrom(sub(pose.shoulderR, pose.shoulderL), sub(pose.neck, pose.chest));
}

export function toLocal(frame: Frame, v: Vec3): Vec3 {
  return [dot(v, frame.right), dot(v, frame.up), dot(v, frame.forward)];
}

export function toWorld(frame: Frame, v: Vec3): Vec3 {
  return [
    frame.right[0] * v[0] + frame.up[0] * v[1] + frame.forward[0] * v[2],
    frame.right[1] * v[0] + frame.up[1] * v[1] + frame.forward[1] * v[2],
    frame.right[2] * v[0] + frame.up[2] * v[1] + frame.forward[2] * v[2],
  ];
}

export function carriedAlong(from: Vec3, to: Vec3, v: Vec3): Vec3 {
  const hinge = cross(from, to);
  const sine = length(hinge);
  return sine < 1e-9 ? v : rotateAround(v, scale(hinge, 1 / sine), Math.atan2(sine, dot(from, to)));
}
