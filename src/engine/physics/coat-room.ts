import { LIMB, sideSign, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { frameOf } from '../body/frames.ts';
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { CLOTH } from './cape.ts';

const ELBOW_SHARE = 0.5;

function besideLeg(point: Vec3, hip: Vec3, knee: Vec3, outward: Vec3): Vec3 {
  const along = sub(knee, hip);
  const share = Math.min(1, Math.max(0, dot(sub(point, hip), along) / dot(along, along)));
  const away = sub(point, add(hip, scale(along, share)));
  const aside = dot(away, outward);
  const around = length(sub(away, scale(outward, aside)));
  const needed = Math.sqrt(Math.max(0, CLOTH.handRoom * CLOTH.handRoom - around * around));
  return aside >= needed ? point : add(point, scale(outward, needed - aside));
}

function clearedArm(pose: BodyPose, side: Side): readonly (readonly [Joint, Vec3])[] {
  const outward = scale(normalize(sub(pose.hipR, pose.hipL)), sideSign(side));
  const hip = pose[`hip${side}`];
  const hangingKnee = sub(hip, scale(frameOf(pose, 'pelvis').up, LIMB.thigh));
  const wrist = besideLeg(pose[`wrist${side}`], hip, hangingKnee, outward);
  if (wrist === pose[`wrist${side}`]) return [];
  const moved = sub(wrist, pose[`wrist${side}`]);
  return [[`elbow${side}`, add(pose[`elbow${side}`], scale(moved, ELBOW_SHARE))], [`wrist${side}`, wrist], [`hand${side}`, add(pose[`hand${side}`], moved)]];
}

export function armsClearOfCoat(pose: BodyPose): BodyPose {
  const moved = SIDES.flatMap((side) => clearedArm(pose, side));
  return moved.length === 0 ? pose : ({ ...pose, ...Object.fromEntries(moved) } as BodyPose);
}
