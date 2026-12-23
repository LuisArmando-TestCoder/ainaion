import { acrobatic, type Acrobatics } from '../anim/acrobatics.ts';
import { swimPose } from '../anim/swim.ts';
import { targetPose, UPRIGHT, type FootGround, type Lean } from '../anim/gait.ts';
import { JOINTS, LIMB, type BodyPose } from '../body/anatomy.ts';
import { blendedPose } from '../body/pose-blend.ts';
import { add, cross, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { PARKOUR } from './parkour.ts';
import { upOf, type Ground, type WalkerState } from './walker.ts';

function bodyToWorld(walker: WalkerState): (point: Vec3) => Vec3 {
  const up = upOf(walker);
  const right = cross(up, walker.forward);
  return (point) => add(add(add(walker.position, scale(right, point[0])), scale(up, point[1])), scale(walker.forward, point[2]));
}

export function footGround(walker: WalkerState, ground: Ground): FootGround {
  const toWorld = bodyToWorld(walker);
  const radius = length(walker.position);
  return (side, forward) => ground.under(normalize(toWorld([side * LIMB.hipHalfWidth, 0, forward]))).radius - radius;
}

export function acrobaticsOf(walker: WalkerState): Acrobatics {
  const rising = Math.max(-1, Math.min(1, -walker.fallSpeed / PARKOUR.jump.speed));
  return { air: walker.air * (1 - walker.swim), rising, feat: walker.feat, progress: walker.featProgress };
}

export function worldTarget(walker: WalkerState, ground: Ground, lean: Lean = UPRIGHT, seconds = 0): BodyPose {
  const walking = targetPose(walker.phase, walker.speed, footGround(walker, ground), lean, seconds, walker.slide);
  const local = acrobatic(blendedPose(walking, swimPose(walker.phase), walker.swim), acrobaticsOf(walker));
  const toWorld = bodyToWorld(walker);
  return Object.fromEntries(JOINTS.map((joint) => [joint, toWorld(local[joint])])) as BodyPose;
}
