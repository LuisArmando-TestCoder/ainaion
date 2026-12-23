/** @central How fast each joint may turn: JOINT_TOP_SPEED caps every joint that JOINT_LIMITS gives an angle range, JOINT_TOP_QUICKENING caps how suddenly the upper body's joints may change speed, `jointSpeeds` and `flickeringJoints` measure a move against them, and `heldSteady` is the lock that keeps a drawn pose from snapping or flickering. The legs have no quickening cap because a planted foot must follow the ground exactly: the gait keeps them smooth and tests/joint-speeds.test.ts checks it. */
import { cross, dot, length, normalize, scale, sub, add, type Vec3 } from '../math/vec3.ts';
import type { BodyPose, Joint } from './anatomy.ts';
import { frameOf, toLocal, toWorld } from './frames.ts';
import { bendHingeBy, enforceLimits, hingeBend, limitExcess, worstExcess, JOINT_LIMITS, rotateSubtree, turnSubtree, type JointLimit, type MutablePose, type SwingLimit } from './joint-limits.ts';

export const JOINT_TOP_SPEED = {
  belly: 360,
  neck: 480,
  hip: 1400,
  knee: 2200,
  ankle: 1800,
  shoulder: 1100,
  elbow: 1300,
  wrist: 1400,
} as const;

export const JOINT_TOP_QUICKENING = {
  belly: 20000,
  neck: 8000,
  shoulder: 16000,
  elbow: 20000,
  wrist: 22000,
} as const;

export const JOINT_FLICKER = {
  leastSpeed: 240,
  reversal: 0.5,
} as const;

export type TurningJoint = keyof typeof JOINT_TOP_SPEED;

export interface JointSpeed {
  readonly pivot: Joint;
  readonly degreesPerSecond: number;
  readonly top: number;
}

const DEGREE = Math.PI / 180;
const STRAIGHT = 1e-6;

export function topSpeedOf(pivot: Joint): number {
  return JOINT_TOP_SPEED[pivot.replace(/[LR]$/, '') as TurningJoint];
}

const along = (pose: BodyPose, from: Joint, to: Joint): Vec3 => normalize(sub(pose[to], pose[from]));
const angleBetween = (a: Vec3, b: Vec3): number => Math.atan2(length(cross(a, b)), dot(a, b));

function swingOf(pose: BodyPose, limit: SwingLimit): Vec3 {
  return toLocal(frameOf(pose, limit.frame), along(pose, limit.pivot, limit.child));
}

type Bending = Exclude<JointLimit, SwingLimit>;

function bendsOf(poses: readonly BodyPose[], limit: Bending): readonly number[] {
  const signed = limit.kind === 'hinge' ? poses.map((pose) => hingeBend(pose, limit)) : [null];
  if (signed.every((bend) => bend !== null)) return signed.map((bend) => bend * DEGREE);
  return poses.map((pose) => angleBetween(along(pose, limit.parent, limit.pivot), along(pose, limit.pivot, limit.child)));
}

function bentBy(before: BodyPose, after: BodyPose, limit: Bending): number {
  const [from, to] = bendsOf([before, after], limit);
  return to - from;
}

function turned(before: BodyPose, after: BodyPose, limit: JointLimit): number {
  if (limit.kind === 'swing') return angleBetween(swingOf(before, limit), swingOf(after, limit));
  return Math.abs(bentBy(before, after, limit));
}

export function jointSpeeds(before: BodyPose, after: BodyPose, seconds: number): readonly JointSpeed[] {
  return JOINT_LIMITS.map((limit) => ({ pivot: limit.pivot, degreesPerSecond: turned(before, after, limit) / DEGREE / seconds, top: topSpeedOf(limit.pivot) }));
}

export function fastestJoint(before: BodyPose, after: BodyPose, seconds: number): JointSpeed {
  return jointSpeeds(before, after, seconds).reduce((worst, next) => (next.degreesPerSecond / next.top > worst.degreesPerSecond / worst.top ? next : worst));
}

const UNBOUND = Infinity;

function quickeningOf(pivot: Joint): number {
  return (JOINT_TOP_QUICKENING as Partial<Record<TurningJoint, number>>)[pivot.replace(/[LR]$/, '') as TurningJoint] ?? UNBOUND;
}

interface Allowance {
  readonly farthest: number;
  readonly quickest: number;
}

function allowanceOf(limit: JointLimit, seconds: number): Allowance {
  return { farthest: topSpeedOf(limit.pivot) * DEGREE * seconds, quickest: quickeningOf(limit.pivot) * DEGREE * seconds * seconds };
}

function steadied(wanted: Vec3, last: Vec3, allowance: Allowance): Vec3 {
  const far = length(wanted);
  if (far === 0) return wanted;
  const braking = Math.sqrt(2 * allowance.quickest * far);
  const capped = scale(wanted, Math.min(1, allowance.farthest / far, braking / far));
  const change = sub(capped, last);
  const sudden = length(change);
  return sudden <= allowance.quickest ? capped : add(last, scale(change, allowance.quickest / sudden));
}

const IN_RANGE = 0.01;

function within(from: Vec3, aim: Vec3, farthest: number): Vec3 {
  const angle = angleBetween(from, aim);
  if (angle <= farthest) return aim;
  return normalize(add(scale(from, Math.sin(angle - farthest)), scale(aim, Math.sin(farthest))));
}

function aimSwing(pose: MutablePose, limit: SwingLimit, local: Vec3): void {
  turnSubtree(pose, limit.child, limit.pivot, toWorld(frameOf(pose, limit.frame), local));
}

function holdSwing(earlier: BodyPose, previous: BodyPose, pose: MutablePose, limit: SwingLimit, allowance: Allowance): void {
  const [before, from, to] = [swingOf(earlier, limit), swingOf(previous, limit), swingOf(pose, limit)];
  const steady = normalize(add(from, steadied(sub(to, from), sub(from, before), allowance)));
  aimSwing(pose, limit, within(from, steady, allowance.farthest));
  if (limitExcess(pose, limit) > IN_RANGE) aimSwing(pose, limit, within(from, to, allowance.farthest));
}

function bendBy(pose: MutablePose, limit: Bending, signed: boolean, angle: number): void {
  if (signed && limit.kind === 'hinge') return bendHingeBy(pose, limit, angle / DEGREE);
  const hinge = cross(along(pose, limit.parent, limit.pivot), along(pose, limit.pivot, limit.child));
  if (length(hinge) >= STRAIGHT) rotateSubtree(pose, limit.child, pose[limit.pivot], normalize(hinge), angle);
}

function holdBend(earlier: BodyPose, previous: BodyPose, pose: MutablePose, limit: Bending, allowance: Allowance): void {
  const signed = limit.kind === 'hinge' && [earlier, previous, pose].every((each) => hingeBend(each, limit) !== null);
  const [before, from, to] = bendsOf([earlier, previous, pose], limit);
  const steady = steadied([to - from, 0, 0], [from - before, 0, 0], allowance)[0];
  if (signed && limit.kind === 'hinge') return bendBy(pose, limit, signed, Math.max(limit.min * DEGREE, Math.min(limit.max * DEGREE, from + steady)) - to);
  bendBy(pose, limit, signed, from + steady - to);
  if (limitExcess(pose, limit) <= IN_RANGE) return;
  const direct = Math.max(-allowance.farthest, Math.min(allowance.farthest, to - from));
  bendBy(pose, limit, signed, direct - steady);
}

function turnOf(before: BodyPose, after: BodyPose, limit: JointLimit): Vec3 {
  if (limit.kind === 'swing') return sub(swingOf(after, limit), swingOf(before, limit));
  return [bentBy(before, after, limit), 0, 0];
}

export function flickeringJoints(first: BodyPose, second: BodyPose, third: BodyPose, seconds: number): readonly Joint[] {
  const least = JOINT_FLICKER.leastSpeed * DEGREE * seconds;
  return JOINT_LIMITS.filter((limit) => {
    const [there, back] = [turnOf(first, second, limit), turnOf(second, third, limit)];
    return length(there) > least && length(back) > least && dot(there, back) < -JOINT_FLICKER.reversal * length(there) * length(back);
  }).map((limit) => limit.pivot);
}

const RANGE_COMES_FIRST = 1;

export function heldSteady(earlier: BodyPose, previous: BodyPose, next: BodyPose, seconds: number): BodyPose {
  const pose = { ...next } as MutablePose;
  JOINT_LIMITS.forEach((limit) => {
    const allowance = allowanceOf(limit, seconds);
    if (limit.kind === 'swing') holdSwing(earlier, previous, pose, limit, allowance);
    else holdBend(earlier, previous, pose, limit, allowance);
  });
  if (worstExcess(pose).degrees > RANGE_COMES_FIRST && worstExcess(next).degrees <= RANGE_COMES_FIRST) enforceLimits(pose);
  return pose;
}
