import { cross, dot, mix, normalize, sub, type Vec3 } from '../math/vec3.ts';
import type { BodyPose, Side } from './anatomy.ts';

export interface PostureReading {
  readonly trunkPitch: number;
  readonly trunkRoll: number;
  readonly headPitch: number;
  readonly hipHeight: number;
  readonly kneeBend: Readonly<Record<Side, number>>;
  readonly handForward: Readonly<Record<Side, number>>;
  readonly handDrop: Readonly<Record<Side, number>>;
}

const DEGREES = 180 / Math.PI;

function pitchOf(segment: Vec3, up: Vec3, forward: Vec3): number {
  return Math.atan2(dot(segment, forward), dot(segment, up)) * DEGREES;
}

function bendAt(a: Vec3, joint: Vec3, b: Vec3): number {
  const u = normalize(sub(a, joint));
  const v = normalize(sub(b, joint));
  return 180 - Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * DEGREES;
}

export function readPosture(pose: BodyPose, up: Vec3, forward: Vec3, groundRadius: number): PostureReading {
  const right = normalize(cross(up, forward));
  const hips = mix(pose.hipL, pose.hipR, 0.5);
  const trunk = sub(pose.neck, hips);
  const hand = (side: Side): Vec3 => sub(pose[`wrist${side}`], pose[`shoulder${side}`]);
  return {
    trunkPitch: pitchOf(trunk, up, forward),
    trunkRoll: pitchOf(trunk, up, right),
    headPitch: pitchOf(sub(pose.head, pose.neck), up, forward),
    hipHeight: dot(hips, up) - groundRadius,
    kneeBend: { L: bendAt(pose.hipL, pose.kneeL, pose.ankleL), R: bendAt(pose.hipR, pose.kneeR, pose.ankleR) },
    handForward: { L: dot(hand('L'), forward), R: dot(hand('R'), forward) },
    handDrop: { L: -dot(hand('L'), up), R: -dot(hand('R'), up) },
  };
}
