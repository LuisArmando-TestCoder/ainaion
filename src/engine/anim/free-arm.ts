/** @central The arm that has nothing to hold while the other one has hold of something: it goes up and out on purpose, to where it keeps the weight of the body and of what it rides over the support (mappings/rigging/counterweight.ts). `armPoise` is where it should point now and how far the trunk has to come over for the rest, `steppedPoise` takes it there on a spring that never swings past, always round the outside of the shoulder, and `withArmToward` lets the arm point there, straight but for a soft elbow. */
import { type BodyPose, LIMB, type Side, sideSign } from '../body/anatomy.ts';
import { armWeight } from '../body/mass-centre.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { type Counterweight, counterweighed, type Springiness, sprungTo, type Support, type Weight } from '../mappings/rigging/index.ts';
import { add, cross, dot, length, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';

export const FREE_ARM = { straight: 0.985, outward: 0.2 } as const;

const ELBOW_BEHIND: Vec3 = [0, 0, -1];

export interface ArmPoise {
  readonly side: Side;
  readonly toward: Vec3;
  readonly speed: number;
}

export const armDirection = (pose: BodyPose, side: Side): Vec3 => normalize(sub(pose[`wrist${side}`], pose[`shoulder${side}`]));

export function armPoise(pose: BodyPose, side: Side, carried: readonly Weight[], support: Support): { readonly toward: Vec3; readonly left: Counterweight['left'] } {
  const { arm, rest } = armWeight(pose, side);
  const { toward, left } = counterweighed([...carried, rest], [{ pivot: pose[`shoulder${side}`], ...arm }], support);
  return { toward: normalize(add(toward[0]!, [sideSign(side) * FREE_ARM.outward, 0, 0])), left };
}

const angleBetween = (from: Vec3, to: Vec3): number => Math.atan2(length(cross(from, to)), dot(from, to));

function turnedTo(from: Vec3, to: Vec3, angle: number, side: Side): Vec3 {
  const whole = angleBetween(from, to);
  if (whole < 1e-4) return to;
  const roundTheOutside = cross(from, [sideSign(side), 0, 0]);
  const opposite = Math.max(0, -dot(from, to)) ** 2;
  return rotateAround(from, normalize(add(cross(from, to), scale(roundTheOutside, opposite))), Math.min(angle, whole));
}

export function steppedPoise({ side, toward, speed }: ArmPoise, goal: Vec3, spring: Springiness, seconds: number): ArmPoise {
  const turned = sprungTo({ value: 0, speed }, angleBetween(toward, goal), spring, seconds);
  return { side, toward: normalize(turnedTo(toward, goal, Math.max(0, turned.value), side)), speed: Math.max(0, turned.speed) };
}

export function withArmToward(pose: BodyPose, { side, toward }: Omit<ArmPoise, 'speed'>, share: number, elbowTo = ELBOW_BEHIND): BodyPose {
  if (share <= 0) return pose;
  const [shoulder, elbow, wrist, hand] = [pose[`shoulder${side}`], pose[`elbow${side}`], pose[`wrist${side}`], pose[`hand${side}`]];
  const now = armDirection(pose, side);
  const pointed = turnedTo(now, toward, angleBetween(now, toward) * share, side);
  const far = length(sub(wrist, shoulder)) * (1 - share) + (LIMB.upperArm + LIMB.forearm) * FREE_ARM.straight * share;
  const arm = solveTwoBone(shoulder, add(shoulder, scale(pointed, far)), LIMB.upperArm, LIMB.forearm, mix(sub(elbow, mix(shoulder, wrist, 0.5)), elbowTo, share));
  const palm = scale(normalize(mix(normalize(sub(hand, wrist)), pointed, share)), LIMB.hand);
  return { ...pose, [`elbow${side}`]: arm.middle, [`wrist${side}`]: arm.end, [`hand${side}`]: add(arm.end, palm) };
}
