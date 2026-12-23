import { LIMB, REST_POSE, sideSign, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { orthogonalTo } from '../body/frames.ts';
import { add, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';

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
} as const;

export const SWIM_LEG = {
  trailing: { hipForward: -8, hipOutward: 7, knee: 16, ankle: 22 },
  tucked: { hipForward: 46, hipOutward: 30, knee: 100, ankle: 46 },
} as const;

const DEGREE = Math.PI / 180;
const RIGHT: Vec3 = [1, 0, 0];
const FORWARD: Vec3 = [0, 0, 1];
const DOWN: Vec3 = [0, -1, 0];
const REST_MID_HIP: Vec3 = [0, REST_POSE.hipR[1], 0];

function easedHalfStroke(height: number): number {
  return Math.max(0, height) ** 2;
}

function hinged(along: Vec3, degrees: number): Vec3 {
  return rotateAround(along, normalize(orthogonalTo(RIGHT, along)), degrees * DEGREE);
}

function arm(side: Side, shoulder: Vec3, stroke: number): readonly (readonly [Joint, Vec3])[] {
  const sign = sideSign(side);
  const sweeping = easedHalfStroke(Math.sin(stroke));
  const wrist = add(shoulder, [sign * (0.1 + SWIM.spread * sweeping), -0.06 - SWIM.armDip * sweeping, SWIM.reach + SWIM.pull * Math.cos(stroke)]);
  const bent = solveTwoBone(shoulder, wrist, LIMB.upperArm, LIMB.forearm, [sign, -0.4, 0]);
  return [[`shoulder${side}`, shoulder], [`elbow${side}`, bent.middle], [`wrist${side}`, bent.end], [`hand${side}`, add(bent.end, [0, 0, LIMB.hand])]];
}

function leg(side: Side, hip: Vec3, stroke: number): readonly (readonly [Joint, Vec3])[] {
  const tucked = easedHalfStroke(-Math.sin(stroke));
  const angle = (joint: keyof typeof SWIM_LEG.tucked): number => SWIM_LEG.trailing[joint] + (SWIM_LEG.tucked[joint] - SWIM_LEG.trailing[joint]) * tucked;
  const swung = rotateAround(DOWN, RIGHT, -angle('hipForward') * DEGREE);
  const thigh = rotateAround(swung, FORWARD, sideSign(side) * angle('hipOutward') * DEGREE);
  const shin = hinged(thigh, angle('knee'));
  const foot = hinged(shin, -angle('ankle'));
  const reaching = (from: Vec3, along: Vec3, metres: number): Vec3 => add(from, scale(rotateAround(along, RIGHT, SWIM.bodyTilt), metres));
  const knee = reaching(hip, thigh, LIMB.thigh);
  const ankle = reaching(knee, shin, LIMB.shin);
  return [[`hip${side}`, hip], [`knee${side}`, knee], [`ankle${side}`, ankle], [`toe${side}`, reaching(ankle, foot, LIMB.footReach)]];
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
