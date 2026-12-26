/** @central Every acrobatic move the body can make, and the one function that shapes a pose into it: FEATS lists each move's duration, tuck, hand reach and spin, and `acrobatic` applies it to a walking pose. */
import { JOINTS, LIMB, sideSign, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { enforceLimits, type MutablePose } from '../body/joint-limits.ts';
import { somersault, SOMERSAULT } from './somersault.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { add, dot, length, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';

interface FeatShape {
  readonly seconds: number;
  readonly tuck: number;
  readonly hands: Vec3;
  readonly pitch: number;
  readonly twists: number;
  readonly flips: number;
  readonly low: number;
}

const HANDS_FREE: Vec3 = [0.29, -0.77, 0.19];

export const FEATS = {
  none: { seconds: 0, tuck: 0, hands: HANDS_FREE, pitch: 0, twists: 0, flips: 0, low: 0 },
  bullet: { seconds: 0.6, tuck: 0.1, hands: [0.2, 0.8, 0.46], pitch: 1, twists: 1, flips: 0, low: 0 },
  flip: { seconds: SOMERSAULT.seconds, tuck: 1, hands: [0.38, -0.38, 0.48], pitch: 0, twists: 0, flips: 1, low: 0 },
  roll: { seconds: 0.55, tuck: 1, hands: [0.29, -0.19, 0.57], pitch: 0, twists: 0, flips: 1, low: 0.38 },
  step: { seconds: 0.3, tuck: 0.5, hands: [0.42, 0.0, 0.48], pitch: 0.15, twists: 0, flips: 0, low: 0 },
  vault: { seconds: 0.5, tuck: 0.9, hands: [0.23, -0.48, 0.57], pitch: 0.45, twists: 0, flips: 0, low: 0 },
  mantle: { seconds: 0.85, tuck: 0.6, hands: [0.24, 0.76, 0.5], pitch: 0.25, twists: 0, flips: 0, low: 0 },
} as const satisfies Record<string, FeatShape>;

export type Feat = keyof typeof FEATS;

export const AIRBORNE = {
  tuck: 0.45,
  trailingLegShare: 0.55,
  kneeLift: 0.3,
  armsRiseWithLeap: 0.15,
  elbowTurnsBelowShoulder: 0.77,
  elbowTurnsOver: 1.57,
  settleSeconds: 0.14,
  shapeInShare: 0.25,
} as const;

export interface Acrobatics {
  readonly air: number;
  readonly rising: number;
  readonly feat: Feat;
  readonly progress: number;
}

export const ON_THE_GROUND: Acrobatics = { air: 0, rising: 0, feat: 'none', progress: 0 };

const RIGHT: Vec3 = [1, 0, 0];
const UP: Vec3 = [0, 1, 0];
const LEG = LIMB.thigh + LIMB.shin;
const ARM_REACH = LIMB.upperArm + LIMB.forearm;
const TURN = 2 * Math.PI;

const swellOf = (progress: number): number => Math.sin(Math.PI * Math.max(0, Math.min(1, progress)));

const easedSwellOf = (progress: number): number => {
  const swell = swellOf(progress);
  return swell * swell * (3 - 2 * swell);
};

function swungBetween(from: Vec3, to: Vec3, share: number): Vec3 {
  const [start, end] = [normalize(from), normalize(to)];
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(start, end))));
  const far = length(from) + (length(to) - length(from)) * share;
  if (angle < 1e-4) return scale(start, far);
  const along = add(scale(start, Math.sin((1 - share) * angle)), scale(end, Math.sin(share * angle)));
  return scale(normalize(along), far);
}

type Placed = readonly (readonly [Joint, Vec3])[];

function tuckedLeg(pose: BodyPose, side: Side, tuck: number): Placed {
  const sign = sideSign(side);
  const hip = pose[`hip${side}`];
  const share = tuck * (side === 'L' ? 1 : AIRBORNE.trailingLegShare);
  const hanging = add(hip, [sign * 0.03, -LEG * (1 - 0.5 * share), LEG * AIRBORNE.kneeLift * share]);
  const leg = solveTwoBone(hip, hanging, LIMB.thigh, LIMB.shin, [sign * 0.2, 0, 1]);
  const pointed: Vec3 = add(leg.end, [0, -0.6 * LIMB.foot, 0.8 * LIMB.foot]);
  return [[`knee${side}`, leg.middle], [`ankle${side}`, leg.end], [`toe${side}`, pointed]];
}

function reachingArm(pose: BodyPose, side: Side, move: Acrobatics): Placed {
  const sign = sideSign(side);
  const shoulder = pose[`shoulder${side}`];
  const free: Vec3 = [sign * HANDS_FREE[0], HANDS_FREE[1] + AIRBORNE.armsRiseWithLeap * move.rising, HANDS_FREE[2]];
  const [across, rise, ahead] = FEATS[move.feat].hands;
  const goal = add(shoulder, scale(swungBetween(free, [sign * across, rise, ahead], easedSwellOf(move.progress)), ARM_REACH));
  const raised = Math.max(0, Math.min(1, ((goal[1] - shoulder[1]) / ARM_REACH + AIRBORNE.elbowTurnsBelowShoulder) / AIRBORNE.elbowTurnsOver));
  const overhead = raised * raised * (3 - 2 * raised);
  const arm = solveTwoBone(shoulder, goal, LIMB.upperArm, LIMB.forearm, mix([sign, -0.4, -0.3], [sign * 0.6, 0, 1], overhead));
  return [[`elbow${side}`, arm.middle], [`wrist${side}`, arm.end], [`hand${side}`, add(arm.end, scale(normalize(sub(arm.end, arm.middle)), LIMB.hand))]];
}

function spun(pose: BodyPose, move: Acrobatics): BodyPose {
  const shape = FEATS[move.feat];
  const swell = swellOf(move.progress);
  const pitch = shape.pitch * swell + TURN * shape.flips * move.progress;
  const twist = TURN * shape.twists * move.progress;
  if (pitch === 0 && twist === 0 && shape.low === 0) return pose;
  const pivot = mix(pose.pelvis, pose.chest, 0.5);
  const spine = rotateAround(UP, RIGHT, pitch);
  const sunk: Vec3 = [0, -shape.low * pivot[1] * swell, 0];
  const turned = (point: Vec3): Vec3 => add(add(pivot, sunk), rotateAround(rotateAround(sub(point, pivot), RIGHT, pitch), spine, twist));
  return Object.fromEntries(JOINTS.map((joint) => [joint, turned(pose[joint])])) as BodyPose;
}

export function acrobatic(pose: BodyPose, move: Acrobatics): BodyPose {
  if (move.air <= 0 && move.feat === 'none') return pose;
  if (move.feat === 'flip') return somersault(pose, move.progress);
  const shape = FEATS[move.feat];
  const swell = swellOf(move.progress);
  const loose = Math.max(move.air, Math.min(1, swell / AIRBORNE.shapeInShare) * Math.sign(shape.seconds));
  const tuck = Math.min(1, AIRBORNE.tuck * move.air + shape.tuck * swell);
  const limbs = SIDES.flatMap((side) => [...tuckedLeg(pose, side, tuck), ...reachingArm(pose, side, move)]);
  const eased = limbs.map(([joint, point]) => [joint, mix(pose[joint], point, loose)] as const);
  const shaped = { ...pose, ...Object.fromEntries(eased) } as MutablePose;
  enforceLimits(shaped);
  return spun(shaped, move);
}
