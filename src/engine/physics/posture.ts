import { acrobatic, type Acrobatics } from '../anim/acrobatics.ts';
import { clinging, type HangingBody, type HoldMotion } from '../anim/hanging.ts';
import { compressed, RELAXED, type JointSprings } from '../anim/joint-springs.ts';
import { alighted } from '../anim/landings.ts';
import { leapt } from '../anim/leaping.ts';
import { slidden, SLIDING, slidingYaw, type SlideMotion } from '../anim/sliding.ts';
import { swimPose } from '../anim/swim.ts';
import { targetPose, UPRIGHT, type FootGround, type Lean } from '../anim/gait.ts';
import { JOINTS, LIMB, type BodyPose } from '../body/anatomy.ts';
import { blendedPose } from '../body/pose-blend.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { hipsUnder, legsUnder, rolledBy } from './climbing/body-hang.ts';
import { HANG, lastsFor, type Hold } from './hanging.ts';
import { alightMotion } from './landing.ts';
import { armsFreeIn, centreOf, leapMotion } from './leaping.ts';
import { SLIDE } from './sliding.ts';
import { PARKOUR } from './parkour.ts';
import { gravityOf, upOf, type Ground, type WalkerState } from './walker.ts';

const CLOSE_TO_THE_GROUND = 0.3;

export function bodyToWorld(walker: WalkerState): (point: Vec3) => Vec3 {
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

export function slideMotion({ position, skid, leap }: Pick<WalkerState, 'position' | 'skid' | 'leap'>, ground: Pick<Ground, 'pullAt'>): SlideMotion {
  const gravity = gravityOf(ground, position);
  return { lead: skid.lead, dig: skid.dig, edge: skid.edge / SLIDE.grip, aside: skid.aside / gravity, ahead: skid.ahead / gravity, sunk: Math.max(0, -centreOf(leap)) };
}

export const slidingHeadTurn = (walker: WalkerState, ground: Pick<Ground, 'pullAt'>): number => slidingYaw(slideMotion(walker, ground)) * SLIDING.headTurnsBack * smoothstep(0, 1, walker.slide);

export function acrobaticsOf(walker: WalkerState): Acrobatics {
  const rising = Math.max(-1, Math.min(1, -walker.fallSpeed / PARKOUR.jump.speed));
  const air = walker.leap.stage === 'none' && walker.landing === null ? walker.air * (1 - walker.swim) : 0;
  return { air, rising, feat: walker.feat, progress: walker.featProgress };
}

function hangingBody({ body, legs }: Hold): HangingBody {
  return { under: hipsUnder(body, { ahead: [0, 1, 0], aside: [1, 0, 0] }), legsUnder: legsUnder(body), roll: rolledBy(body, 0).roll.trunk, frees: body.frees, arms: { L: body.arms.L.value, R: body.arms.R.value }, legs: { L: legs.L.value, R: legs.R.value } };
}

function holdMotion(walker: WalkerState, hold: Hold): HoldMotion {
  const up = upOf(walker);
  const right = cross(up, walker.forward);
  const local = (point: Vec3): Vec3 => {
    const apart = sub(point, walker.position);
    return [dot(apart, right), dot(apart, up), dot(apart, walker.forward)];
  };
  return { stage: hold.stage, through: Math.min(1, hold.seconds / lastsFor(hold.stage)), held: hold.held, rim: local(hold.edge), grips: { L: local(hold.grips.L), R: local(hold.grips.R) }, lead: hold.lead, onTop: HANG.onTop, body: hangingBody(hold) };
}

export function worldTarget(walker: WalkerState, ground: Ground, lean: Lean = UPRIGHT, seconds = 0, springs: JointSprings = RELAXED): BodyPose {
  const around = footGround(walker, ground);
  const toWorld = bodyToWorld(walker);
  if (walker.hold !== null) {
    const clung = clinging(targetPose(walker.phase, 0, undefined, lean, seconds), holdMotion(walker, walker.hold), around);
    return Object.fromEntries(JOINTS.map((joint) => [joint, toWorld(clung[joint])])) as BodyPose;
  }
  const underFeet = walker.leap.stage === 'flying' ? groundInFlight(around) : around;
  const walking = blendedPose(targetPose(walker.phase, walker.speed, underFeet, lean, seconds), swimPose(walker.phase), walker.swim);
  const upright = leapt(walking, leapMotion(walker.leap), walker.leapArms, underFeet);
  const sprung = walker.landing ? alighted(upright, alightMotion(walker.landing, walker.leap.landsIn, centreOf(walker.leap)), underFeet, springs) : compressed(upright, springs, { share: 1 - walker.swim, onFeet: 1 - walker.air, freeArms: armsFreeIn(walker.leap) });
  const low = walker.slide > 0 ? blendedPose(sprung, slidden(slideMotion(walker, ground), underFeet), smoothstep(0, 1, walker.slide)) : sprung;
  const local = acrobatic(low, acrobaticsOf(walker));
  return Object.fromEntries(JOINTS.map((joint) => [joint, toWorld(local[joint])])) as BodyPose;
}
