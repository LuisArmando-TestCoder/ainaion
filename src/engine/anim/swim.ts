import { LIMB, REST_POSE, sideSign, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { add, mix, rotateAround, sub, type Vec3 } from '../math/vec3.ts';

export const SWIM = {
  depth: 0.85,
  speed: 0.9,
  strokesPerSecond: 0.75,
  treadingShare: 0.35,
  settleSeconds: 0.6,
  bodyBelowSurface: 0.2,
  bodyTilt: 1.15,
  headTilt: 0.2,
  hipsBehind: 0.3,
  reach: 0.3,
  pull: 0.22,
  spread: 0.24,
  armDip: 0.12,
  legTrail: 0.55,
  kick: 0.38,
  kneeSpread: 0.16,
  kneeDrop: 0.14,
} as const;

const RIGHT: Vec3 = [1, 0, 0];
const REST_MID_HIP: Vec3 = [0, REST_POSE.hipR[1], 0];
const LEG = LIMB.thigh + LIMB.shin;

function arm(side: Side, shoulder: Vec3, stroke: number): readonly (readonly [Joint, Vec3])[] {
  const sign = sideSign(side);
  const sweeping = Math.max(0, Math.sin(stroke));
  const wrist = add(shoulder, [sign * (0.1 + SWIM.spread * sweeping), -0.06 - SWIM.armDip * sweeping, SWIM.reach + SWIM.pull * Math.cos(stroke)]);
  const bent = solveTwoBone(shoulder, wrist, LIMB.upperArm, LIMB.forearm, [sign, -0.4, 0]);
  return [[`shoulder${side}`, shoulder], [`elbow${side}`, bent.middle], [`wrist${side}`, bent.end], [`hand${side}`, add(bent.end, [0, 0, LIMB.hand])]];
}

function leg(side: Side, hip: Vec3, stroke: number): readonly (readonly [Joint, Vec3])[] {
  const sign = sideSign(side);
  const tucked = Math.max(0, -Math.sin(stroke));
  const ankle = add(hip, [sign * SWIM.kneeSpread * tucked, -0.05 - SWIM.kneeDrop * tucked, -LEG * (SWIM.legTrail + SWIM.kick * (1 - tucked))]);
  const bent = solveTwoBone(hip, ankle, LIMB.thigh, LIMB.shin, [sign * 0.6, -1, 0.3]);
  return [[`hip${side}`, hip], [`knee${side}`, bent.middle], [`ankle${side}`, bent.end], [`toe${side}`, add(bent.end, [0, -0.04, -LIMB.footReach])]];
}

export function swimPose(phase: number): BodyPose {
  const stroke = 2 * Math.PI * phase;
  const midHip: Vec3 = [0, SWIM.depth - SWIM.bodyBelowSurface, -SWIM.hipsBehind];
  const trunk = (joint: Joint): Vec3 => add(midHip, rotateAround(sub(REST_POSE[joint], REST_MID_HIP), RIGHT, SWIM.bodyTilt));
  const neck = trunk('neck');
  const head = add(neck, rotateAround(sub(REST_POSE.head, REST_POSE.neck), RIGHT, SWIM.headTilt));
  return Object.fromEntries([
    ['pelvis', trunk('pelvis')],
    ['belly', trunk('belly')],
    ['chest', trunk('chest')],
    ['neck', neck],
    ['head', head],
    ...SIDES.flatMap((side) => [...arm(side, trunk(`shoulder${side}`), stroke), ...leg(side, trunk(`hip${side}`), stroke)]),
  ]) as BodyPose;
}

export function afloat(pose: BodyPose, swimming: BodyPose, swim: number): BodyPose {
  if (swim <= 0) return pose;
  return Object.fromEntries(Object.entries(pose).map(([joint, point]) => [joint, mix(point, swimming[joint as Joint], swim)])) as BodyPose;
}
