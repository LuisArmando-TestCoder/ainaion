import { targetPose } from '../../src/engine/anim/gait.ts';
import { descendants, type BodyPose, type Joint } from '../../src/engine/body/anatomy.ts';
import { add, rotateAround, sub, type Vec3 } from '../../src/engine/math/vec3.ts';

const RIGHT: Vec3 = [1, 0, 0];
const DEGREE = Math.PI / 180;

export interface Bend {
  readonly name: string;
  readonly pivot: Joint;
  readonly moving: Joint;
  readonly degrees: number;
}

export const RANGE_OF_MOTION: readonly Bend[] = [
  { name: 'knee flexed', pivot: 'kneeL', moving: 'ankleL', degrees: 120 },
  { name: 'hip flexed', pivot: 'hipL', moving: 'kneeL', degrees: -95 },
  { name: 'elbow flexed', pivot: 'elbowR', moving: 'wristR', degrees: -130 },
  { name: 'shoulder raised', pivot: 'shoulderR', moving: 'elbowR', degrees: -150 },
];

export function standing(): BodyPose {
  return targetPose(0, 0);
}

export function bent(pose: BodyPose, bend: Bend, fraction = 1): BodyPose {
  const centre = pose[bend.pivot];
  const moved = new Set(descendants(bend.moving));
  const angle = bend.degrees * DEGREE * fraction;
  return Object.fromEntries(
    Object.entries(pose).map(([joint, point]) => [joint, moved.has(joint as Joint) ? add(centre, rotateAround(sub(point, centre), RIGHT, angle)) : point]),
  ) as BodyPose;
}
