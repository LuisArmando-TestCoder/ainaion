/** @central The body in a slide. It stands side on over bent legs, one foot ahead of the other, and leans along the push of the ground: square to the slope when it runs free, into the turn when it carves, and back against the way when it brakes, with the feet swung across. Nothing here chooses a lean; `felt` brings it from physics/sliding.ts. A `SlideStyle` changes what the trunk and the arms add to it, which is how anim/riding-poses.ts makes every posture on a hoverboard out of this one stance. In a hard turn the inner hand comes down to the ground. */
import { arranged, footPlaceOf, type ArmBones, type FootPlace } from '../body/arranged.ts';
import { type Joint, JOINTS, LIMB, REST_POSE, SIDES, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { elbowAim, enforceLimits, enforceWithTurningHips, JOINT_LIMITS, type JointLimit, limitExcess, type MutablePose } from '../body/joint-limits.ts';
import { massCentre } from '../body/mass-centre.ts';
import { bentToward, solveTwoBone } from '../body/two-bone.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { turnBetween } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { GAIT, type FootGround } from './gait.ts';
import { swungArm, type ArmSwing } from './leaping.ts';

export const SLIDING = {
  turnsAside: 0.62,
  digsAcross: 0.62,
  facesTheTurn: 0.22,
  headTurnsBack: 0.95,
  stance: { ahead: 0.32, behind: 0.27, wide: 0.05 },
  feetTurn: { lead: 0.7, rear: 1.15 },
  deep: 0.24,
  deeperInATurn: 0.05,
  higherFacingIn: 0.17,
  trunkLeans: { free: 0.42, facingTheTurn: 0.16 },
  arms: {
    lead: { swing: 0.35, bend: 0.4, aside: 0.95 },
    rear: { swing: -0.3, bend: 0.55, aside: 1.05 },
    risesOutside: 0.45,
  },
  kneesIn: { spares: 0.5, halvings: 6 },
  hand: { from: 0.42, full: 0.6, aside: 0.3, clears: 0.03 },
} as const;

export interface SlideMotion {
  readonly aside: number;
  readonly ahead: number;
  readonly edge: number;
  readonly dig: number;
  readonly lead: Side;
  readonly sunk: number;
}

export interface SlideStyle {
  readonly leans: number;
  readonly twists: number;
  readonly tilts: number;
  readonly kneesIn: number;
  readonly doHipsTurn?: boolean;
  readonly arms: Readonly<Record<'lead' | 'rear', ArmSwing>>;
}

export const PLAIN_SLIDE: SlideStyle = { leans: 0, twists: 0, tilts: 0, kneesIn: 0, arms: SLIDING.arms };

const UP: Vec3 = [0, 1, 0];
const STANDING = massCentre(REST_POSE);

export function slidingYaw({ lead, dig, edge }: Pick<SlideMotion, 'lead' | 'dig' | 'edge'>): number {
  return -sideSign(lead) * (SLIDING.turnsAside + SLIDING.digsAcross * dig) - SLIDING.facesTheTurn * edge;
}

function footOnGround(side: Side, motion: SlideMotion, yaw: number, ground: FootGround): FootPlace {
  const { stance, feetTurn } = SLIDING;
  const isLead = side === motion.lead;
  const heightAt = (point: Vec3): number => ground(point[0] / LIMB.hipHalfWidth, point[2]);
  const flat = rotateAround(footPlaceOf(REST_POSE, side).foot, UP, yaw * (isLead ? feetTurn.lead : feetTurn.rear));
  const [x, z] = [sideSign(side) * stance.wide, isLead ? stance.ahead : -stance.behind];
  const ankle: Vec3 = [x, heightAt([x, 0, z]) + LIMB.ankleHeight, z];
  const level = add(ankle, flat);
  const toe: Vec3 = [level[0], Math.max(heightAt(level) + GAIT.toeClearance, ankle[1] - LIMB.footReach), level[2]];
  return { ankle, foot: scale(normalize(sub(toe, ankle)), Math.hypot(...flat)) };
}

export function feetInTheSlide(motion: SlideMotion, ground: FootGround): Readonly<Record<Side, FootPlace>> {
  const yaw = slidingYaw(motion);
  return { L: footOnGround('L', motion, yaw, ground), R: footOnGround('R', motion, yaw, ground) };
}

function handDown(pose: BodyPose, motion: SlideMotion, ground: FootGround): BodyPose {
  const { from, full, aside, clears } = SLIDING.hand;
  const share = smoothstep(from, full, Math.abs(motion.aside));
  if (share === 0) return pose;
  const inward = -Math.sign(motion.aside);
  const side: Side = sideSign('R') === inward ? 'R' : 'L';
  const [shoulder, wrist] = [pose[`shoulder${side}`], pose[`wrist${side}`]];
  const x = shoulder[0] + inward * aside;
  const goal: Vec3 = [x, ground(x / LIMB.hipHalfWidth, shoulder[2]) + LIMB.hand + clears, shoulder[2]];
  const reached = mix(wrist, goal, share);
  const arm = solveTwoBone(shoulder, reached, LIMB.upperArm, LIMB.forearm, elbowAim(pose, side, sub(reached, shoulder)));
  const hand = scale(normalize(mix(sub(pose[`hand${side}`], wrist), [inward * LIMB.hand * 0.5, -LIMB.hand, 0], share)), LIMB.hand);
  return { ...pose, [`elbow${side}`]: arm.middle, [`wrist${side}`]: arm.end, [`hand${side}`]: add(arm.end, hand) };
}

const LEG_LIMITS = { L: legLimits('L'), R: legLimits('R') };
const isLegWithinLimits = (pose: BodyPose, side: Side): boolean => LEG_LIMITS[side].every((limit) => limitExcess(pose, limit) < SLIDING.kneesIn.spares);

function legLimits(side: Side): readonly JointLimit[] {
  const pivots: readonly Joint[] = [`hip${side}`, `knee${side}`, `ankle${side}`];
  return JOINT_LIMITS.filter(({ pivot }) => pivots.includes(pivot));
}

function farthestWithin(wanted: number, isWithin: (share: number) => boolean): number {
  if (isWithin(wanted)) return wanted;
  let [least, most] = [0, wanted];
  for (let halved = 0; halved < SLIDING.kneesIn.halvings; halved++) {
    const middle = (least + most) / 2;
    if (isWithin(middle)) least = middle;
    else most = middle;
  }
  return least;
}

function kneesTogether(pose: BodyPose, share: number): BodyPose {
  if (share === 0) return pose;
  const middle = mix(pose.kneeL, pose.kneeR, 0.5);
  return SIDES.reduce((bent, side) => {
    const [hip, knee, ankle] = [pose[`hip${side}`], pose[`knee${side}`], pose[`ankle${side}`]];
    const bends = normalize(bentToward(hip, knee, ankle));
    const inward = normalize(bentToward(hip, middle, ankle));
    const at = (part: number): BodyPose => ({ ...bent, [`knee${side}`]: solveTwoBone(hip, ankle, LIMB.thigh, LIMB.shin, mix(bends, inward, part)).middle });
    return at(farthestWithin(share, (part) => isLegWithinLimits(at(part), side)));
  }, pose);
}

export function slidden(motion: SlideMotion, ground: FootGround, style: SlideStyle = PLAIN_SLIDE): BodyPose {
  const yaw = slidingYaw(motion);
  const feet = feetInTheSlide(motion, ground);
  const pivot = sub(mix(feet.L.ankle, feet.R.ankle, 0.5), [0, LIMB.ankleHeight, 0]);
  const pushed: Vec3 = normalize([-motion.aside, 1, motion.ahead]);
  const [tilt, back] = [turnBetween(UP, pushed), turnBetween(pushed, UP)];
  const turnedIn = (vector: Vec3): Vec3 => rotateAround(rotateByQuaternion(back, vector), UP, -yaw);
  const turnedOut = (vector: Vec3): Vec3 => rotateByQuaternion(tilt, rotateAround(vector, UP, yaw));
  const place = (side: Side): FootPlace => ({ ankle: turnedIn(sub(feet[side].ankle, pivot)), foot: turnedIn(feet[side].foot) });
  const { risesOutside } = SLIDING.arms;
  const { lead, rear } = style.arms;
  const arm = (side: Side): ArmBones => {
    const shape = side === motion.lead ? lead : rear;
    const outside = Math.max(0, sideSign(side) * motion.aside);
    return swungArm(side, { ...shape, aside: shape.aside + risesOutside * outside });
  };
  const facesIn = Math.min(1, Math.max(0, sideSign(motion.lead) * 2 * motion.aside));
  const depth = SLIDING.deep + SLIDING.deeperInATurn * Math.min(1, Math.abs(motion.edge)) - SLIDING.higherFacingIn * facesIn + motion.sunk;
  const { free, facingTheTurn } = SLIDING.trunkLeans;
  const body = arranged(REST_POSE, { feet: { L: place('L'), R: place('R') }, lean: free + (facingTheTurn - free) * facesIn + style.leans, twist: style.twists, tilt: style.tilts, arms: (_, side) => arm(side), centre: [0, STANDING[1] - depth, 0], doHipsTurn: style.doHipsTurn === true });
  const inPlace = Object.fromEntries(JOINTS.map((joint) => [joint, add(pivot, turnedOut(body[joint]))])) as BodyPose;
  const shaped = { ...handDown(kneesTogether(inPlace, style.kneesIn), motion, ground) } as MutablePose;
  (style.doHipsTurn ? enforceWithTurningHips : enforceLimits)(shaped);
  return shaped;
}
