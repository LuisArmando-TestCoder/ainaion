import { blendedHands, type BodyPose, type HandsPose, JOINTS } from '../engine/body/index.ts';
import { type CameraPose } from '../engine/camera/index.ts';
import { mix, normalize } from '../engine/math/index.ts';

export interface Snapshot {
  readonly body: BodyPose;
  readonly hands: HandsPose;
  readonly camera: CameraPose;
}

export function between(before: Snapshot, after: Snapshot, blend: number): Snapshot {
  return {
    hands: blendedHands(before.hands, after.hands, blend),
    body: Object.fromEntries(JOINTS.map((joint) => [joint, mix(before.body[joint], after.body[joint], blend)])) as BodyPose,
    camera: {
      eye: mix(before.camera.eye, after.camera.eye, blend),
      target: mix(before.camera.target, after.camera.target, blend),
      up: normalize(mix(before.camera.up, after.camera.up, blend)),
      fieldOfView: before.camera.fieldOfView + (after.camera.fieldOfView - before.camera.fieldOfView) * blend,
    },
  };
}
