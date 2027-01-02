/** @central The frame of whoever wears something: its middle is the pelvis, `y` goes up the spine, `x` to the right hip and `z` forward. It turns with the body and not with gravity, so a garment that is only carried along lies right on someone who lies or tumbles. What is laid, moved and drawn on a body all take it from here. */
import { facingTurn, type Pose } from '../math/pose.ts';
import { cross, sub } from '../math/vec3.ts';
import type { BodyPose } from './anatomy.ts';

export function wornFrame({ pelvis, chest, hipL, hipR }: Pick<BodyPose, 'pelvis' | 'chest' | 'hipL' | 'hipR'>): Pose {
  const spine = sub(chest, pelvis);
  return { at: pelvis, turn: facingTurn(cross(sub(hipR, hipL), spine), spine), size: 1 };
}
