import { acrobatic, type Acrobatics } from '../anim/acrobatics.ts';
import { leapt } from '../anim/leaping.ts';
import { slidden, SLIDING, slidingYaw, type SlideMotion } from '../anim/sliding.ts';
import { swimPose } from '../anim/swim.ts';
import { targetPose, UPRIGHT, type FootGround, type Lean } from '../anim/gait.ts';
import { JOINTS, LIMB, type BodyPose } from '../body/anatomy.ts';
import { blendedPose } from '../body/pose-blend.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { centreOf, leapMotion } from './leaping.ts';
import { SLIDE } from './sliding.ts';
import { PARKOUR } from './parkour.ts';
import { GRAVITY, upOf, type Ground, type WalkerState } from './walker.ts';

const CLOSE_TO_THE_GROUND = 0.3;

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

function groundInFlight(under: FootGround): FootGround {
  const below = under(0, 0);
  const nearness = 1 - smoothstep(0, CLOSE_TO_THE_GROUND, -below);
  return (side, forward) => {
    const height = under(side, forward);
    return Math.max(height, (height - below) * nearness);
  };
}

export function slideMotion({ skid, leap }: Pick<WalkerState, 'skid' | 'leap'>): SlideMotion {
  return { lead: skid.lead, dig: skid.dig, edge: skid.edge / SLIDE.grip, aside: skid.aside / GRAVITY, ahead: skid.ahead / GRAVITY, sunk: Math.max(0, -centreOf(leap)) };
}

export const slidingHeadTurn = (walker: WalkerState): number => slidingYaw(slideMotion(walker)) * SLIDING.headTurnsBack * smoothstep(0, 1, walker.slide);

export function acrobaticsOf(walker: WalkerState): Acrobatics {
  const rising = Math.max(-1, Math.min(1, -walker.fallSpeed / PARKOUR.jump.speed));
  const air = walker.leap.stage === 'none' ? walker.air * (1 - walker.swim) : 0;
  return { air, rising, feat: walker.feat, progress: walker.featProgress };
}

export function worldTarget(walker: WalkerState, ground: Ground, lean: Lean = UPRIGHT, seconds = 0): BodyPose {
  const around = footGround(walker, ground);
  const underFeet = walker.leap.stage === 'flying' ? groundInFlight(around) : around;
  const walking = blendedPose(targetPose(walker.phase, walker.speed, underFeet, lean, seconds), swimPose(walker.phase), walker.swim);
  const upright = leapt(walking, leapMotion(walker.leap), underFeet);
  const low = walker.slide > 0 ? blendedPose(upright, slidden(slideMotion(walker), underFeet), smoothstep(0, 1, walker.slide)) : upright;
  const local = acrobatic(low, acrobaticsOf(walker));
  const toWorld = bodyToWorld(walker);
  return Object.fromEntries(JOINTS.map((joint) => [joint, toWorld(local[joint])])) as BodyPose;
}
