import { JOINTS, type BodyPose } from '../engine/body/anatomy.ts';
import type { CameraPose } from '../engine/camera/rig.ts';
import { mix, normalize } from '../engine/math/vec3.ts';

export interface Snapshot {
  readonly body: BodyPose;
  readonly camera: CameraPose;
}

export function between(before: Snapshot, after: Snapshot, blend: number): Snapshot {
  return {
    body: Object.fromEntries(JOINTS.map((joint) => [joint, mix(before.body[joint], after.body[joint], blend)])) as BodyPose,
    camera: {
      eye: mix(before.camera.eye, after.camera.eye, blend),
      target: mix(before.camera.target, after.camera.target, blend),
      up: normalize(mix(before.camera.up, after.camera.up, blend)),
      fieldOfView: before.camera.fieldOfView + (after.camera.fieldOfView - before.camera.fieldOfView) * blend,
    },
  };
}
