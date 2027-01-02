import { add, cross, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { descendants, REST_POSE, SIDES, sideSign, type BodyPose, type Joint, type Side } from './anatomy.ts';
import { aimOf, bentWithin, turnSeen, UPPER_ARM_TURNS, type Bones, type TurnRooms } from './bone-turn.ts';
import { frameOf, orthogonalTo, toLocal, toWorld, type FrameName } from './frames.ts';

export type MutablePose = Record<Joint, Vec3>;

export interface SwingLimit {
  readonly kind: 'swing';
  readonly pivot: Joint;
  readonly child: Joint;
  readonly frame: FrameName;
  readonly side: Side | null;
  readonly forward: number;
  readonly backward: number;
  readonly outward: number;
  readonly inward: number;
}

export interface HingeLimit {
  readonly kind: 'hinge';
  readonly pivot: Joint;
  readonly parent: Joint;
  readonly child: Joint;
  readonly frame: FrameName;
  readonly sign: 1 | -1;
  readonly min: number;
  readonly max: number;
  readonly lateral: number;
  readonly parentShare: number;
}

export interface ConeLimit {
  readonly kind: 'cone';
  readonly pivot: Joint;
  readonly parent: Joint;
  readonly child: Joint;
  readonly halfAngle: number;
}

export interface TurnLimit {
  readonly kind: 'turn';
  readonly pivot: Joint;
  readonly parent: Joint;
  readonly child: Joint;
  readonly frame: FrameName;
  readonly side: Side;
  readonly rooms: TurnRooms;
}

export type JointLimit = SwingLimit | HingeLimit | ConeLimit | TurnLimit;

type HingeAroundRest = Omit<HingeLimit, 'min' | 'max'> & { readonly belowRest: number; readonly aboveRest: number };
type LimitSpec = SwingLimit | HingeAroundRest | ConeLimit | TurnLimit;

const elbowTurn = (side: Side): TurnLimit => ({ kind: 'turn', pivot: `elbow${side}`, parent: `shoulder${side}`, child: `wrist${side}`, frame: 'chest', side, rooms: UPPER_ARM_TURNS });

const HIP_ROTATES = 40;
const KNEES_IN_LINE = 10;

const sided = (side: Side): LimitSpec[] => [
  { kind: 'swing', pivot: `hip${side}`, child: `knee${side}`, frame: 'pelvis', side, forward: 115, backward: 35, outward: 45, inward: 25 },
  { kind: 'hinge', pivot: `knee${side}`, parent: `hip${side}`, child: `ankle${side}`, frame: 'pelvis', sign: 1, belowRest: 6, aboveRest: 142, lateral: HIP_ROTATES, parentShare: 0.6 },
  { kind: 'hinge', pivot: `ankle${side}`, parent: `knee${side}`, child: `toe${side}`, frame: 'pelvis', sign: -1, belowRest: 55, aboveRest: 25, lateral: 38, parentShare: 0.7 },
  { kind: 'swing', pivot: `shoulder${side}`, child: `elbow${side}`, frame: 'chest', side, forward: 165, backward: 55, outward: 150, inward: 40 },
  { kind: 'hinge', pivot: `elbow${side}`, parent: `shoulder${side}`, child: `wrist${side}`, frame: 'chest', sign: -1, belowRest: 16, aboveRest: 140, lateral: 40, parentShare: 0 },
  elbowTurn(side),
  { kind: 'cone', pivot: `wrist${side}`, parent: `elbow${side}`, child: `hand${side}`, halfAngle: 65 },
];

const LIMIT_SPECS: readonly LimitSpec[] = [
  { kind: 'swing', pivot: 'belly', child: 'chest', frame: 'pelvis', side: null, forward: 50, backward: 25, outward: 30, inward: 30 },
  { kind: 'swing', pivot: 'neck', child: 'head', frame: 'chest', side: null, forward: 45, backward: 50, outward: 40, inward: 40 },
  ...SIDES.flatMap(sided),
];

const DEGREE = Math.PI / 180;
const FULL_TURN = 360;
const DEGENERATE = 0.3;

function direction(pose: BodyPose, from: Joint, to: Joint): Vec3 {
  return normalize(sub(pose[to], pose[from]));
}

export function rotateSubtree(pose: MutablePose, root: Joint, pivot: Vec3, axis: Vec3, angle: number): void {
  if (Math.abs(angle) < 1e-12) return;
  descendants(root).forEach((joint) => {
    pose[joint] = add(pivot, rotateAround(sub(pose[joint], pivot), axis, angle));
  });
}

export function turnSubtree(pose: MutablePose, root: Joint, pivot: Joint, toward: Vec3): void {
  const current = direction(pose, pivot, root);
  const axis = cross(current, toward);
  const sine = length(axis);
  if (sine < 1e-9) return;
  rotateSubtree(pose, root, pose[pivot], scale(axis, 1 / sine), Math.atan2(sine, dot(current, toward)));
}

interface Swing {
  readonly angle: number;
  readonly allowed: number;
  readonly rest: Vec3;
  readonly tangent: Vec3;
}

const restCache = new Map<SwingLimit, Vec3>();

function restOf(limit: SwingLimit): Vec3 {
  const cached = restCache.get(limit);
  if (cached) return cached;
  const rest = toLocal(frameOf(REST_POSE, limit.frame), direction(REST_POSE, limit.pivot, limit.child));
  restCache.set(limit, rest);
  return rest;
}

export interface SwingRange {
  readonly rest: Vec3;
  readonly front: Vec3;
  readonly side: Vec3;
}

export function swingRange(pose: BodyPose, limit: SwingLimit): SwingRange {
  const frame = frameOf(pose, limit.frame);
  const rest = restOf(limit);
  const front = normalize(orthogonalTo([0, 0, 1], rest));
  const side = normalize(orthogonalTo(orthogonalTo([1, 0, 0], rest), front));
  return { rest: toWorld(frame, rest), front: toWorld(frame, front), side: toWorld(frame, side) };
}

function swingOf(pose: BodyPose, limit: SwingLimit): Swing | null {
  const local = toLocal(frameOf(pose, limit.frame), direction(pose, limit.pivot, limit.child));
  const rest = restOf(limit);
  const tangentRaw = orthogonalTo(local, rest);
  if (length(tangentRaw) < 1e-9) return null;
  const tangent = normalize(tangentRaw);
  const front = normalize(orthogonalTo([0, 0, 1], rest));
  const side = normalize(orthogonalTo(orthogonalTo([1, 0, 0], rest), front));
  const a = dot(tangent, front);
  const b = dot(tangent, side);
  const rightward = limit.side === 'L' ? limit.inward : limit.outward;
  const leftward = limit.side === 'L' ? limit.outward : limit.inward;
  const along = (a >= 0 ? limit.forward : limit.backward) * DEGREE;
  const across = (b >= 0 ? rightward : leftward) * DEGREE;
  const allowed = 1 / Math.hypot(a / along, b / across);
  return { angle: Math.acos(Math.max(-1, Math.min(1, dot(local, rest)))), allowed, rest, tangent };
}

export interface Hinge {
  readonly bend: number;
  readonly lateral: number;
  readonly axis: Vec3;
  readonly inPlane: Vec3;
}

const turnedNearest = (degrees: number, to: number): number => degrees - FULL_TURN * Math.round((degrees - to) / FULL_TURN);

export function hingeOf(pose: BodyPose, limit: HingeLimit): Hinge | null {
  const upper = direction(pose, limit.parent, limit.pivot);
  const lower = direction(pose, limit.pivot, limit.child);
  const axisRaw = orthogonalTo(frameOf(pose, limit.frame).right, upper);
  if (length(axisRaw) < DEGENERATE) return null;
  const axis = normalize(axisRaw);
  const inPlane = normalize(orthogonalTo(lower, axis));
  const bend = (limit.sign * Math.atan2(dot(cross(upper, inPlane), axis), dot(upper, inPlane))) / DEGREE;
  return { bend: turnedNearest(bend, (limit.min + limit.max) / 2), lateral: Math.asin(Math.max(-1, Math.min(1, dot(lower, axis)))) / DEGREE, axis, inPlane };
}

export function hingeBend(pose: BodyPose, limit: HingeLimit): number | null {
  return hingeOf(pose, limit)?.bend ?? null;
}

export function bendHingeBy(pose: MutablePose, limit: HingeLimit, degrees: number): void {
  const hinge = hingeOf(pose, limit);
  if (hinge) rotateSubtree(pose, limit.child, pose[limit.pivot], hinge.axis, limit.sign * degrees * DEGREE);
}

function coneAngle(pose: BodyPose, limit: ConeLimit): number {
  const upper = direction(pose, limit.parent, limit.pivot);
  const lower = direction(pose, limit.pivot, limit.child);
  return Math.acos(Math.max(-1, Math.min(1, dot(upper, lower)))) / DEGREE;
}

const bonesOf = (pose: BodyPose, { parent, pivot, child }: TurnLimit): Bones => ({ upper: direction(pose, parent, pivot), lower: direction(pose, pivot, child) });

function turnExcess(pose: BodyPose, limit: TurnLimit): number {
  const bones = bonesOf(pose, limit);
  const beyond = Math.abs(turnSeen(frameOf(pose, limit.frame), bones, limit.side, limit.rooms).beyond);
  return beyond === 0 ? 0 : Math.min(beyond, Math.acos(Math.max(-1, Math.min(1, dot(bones.upper, bones.lower)))) / DEGREE);
}

export function elbowAim(pose: BodyPose, side: Side, toward: Vec3, keeps = 1): Vec3 {
  const limit = elbowTurn(side);
  return aimOf(frameOf(pose, limit.frame), bonesOf(pose, limit), side, limit.rooms, toward, keeps);
}

function elbowTurnedOver(pose: BodyPose, side: Side): BodyPose {
  const limit = elbowTurn(side);
  const [shoulder, elbow, wrist] = [pose[`shoulder${side}`], pose[`elbow${side}`], pose[`wrist${side}`]];
  const { beyond } = turnSeen(frameOf(pose, limit.frame), bonesOf(pose, limit), side, limit.rooms);
  const reach = sub(wrist, shoulder);
  if (beyond === 0 || length(reach) < DEGENERATE * length(sub(elbow, shoulder))) return pose;
  return { ...pose, [`elbow${side}`]: add(shoulder, rotateAround(sub(elbow, shoulder), normalize(reach), -sideSign(side) * beyond * DEGREE)) };
}

const TURNS_OVER_IN = 3;
export const withHandsKept = (pose: BodyPose): BodyPose => SIDES.reduce((kept, side) => Array.from({ length: TURNS_OVER_IN }).reduce<BodyPose>((turned) => elbowTurnedOver(turned, side), kept), pose);

export interface BendingRoom {
  readonly ahead: number;
  readonly back: number;
}

const pitchFrom = (rest: Vec3, along: Vec3): number => Math.atan2(along[2], along[1] * Math.sign(rest[1])) / DEGREE;

export function bendingRoom(pose: BodyPose, pivot: Joint): BendingRoom {
  const limit = JOINT_LIMITS.find((each) => each.pivot === pivot);
  if (limit?.kind === 'swing') {
    const rest = restOf(limit);
    const pitch = pitchFrom(rest, toLocal(frameOf(pose, limit.frame), direction(pose, limit.pivot, limit.child))) - pitchFrom(rest, rest);
    return { ahead: limit.forward - pitch, back: limit.backward + pitch };
  }
  const bend = limit?.kind === 'hinge' ? hingeBend(pose, limit) : null;
  return limit?.kind === 'hinge' && bend !== null ? { ahead: limit.max - bend, back: bend - limit.min } : { ahead: 0, back: 0 };
}

export function limitExcess(pose: BodyPose, limit: JointLimit): number {
  if (limit.kind === 'swing') {
    const swing = swingOf(pose, limit);
    return swing ? Math.max(0, swing.angle - swing.allowed) / DEGREE : 0;
  }
  if (limit.kind === 'turn') return turnExcess(pose, limit);
  if (limit.kind === 'cone') return Math.max(0, coneAngle(pose, limit) - limit.halfAngle);
  const hinge = hingeOf(pose, limit);
  if (!hinge) return 0;
  return Math.max(0, limit.min - hinge.bend, hinge.bend - limit.max, Math.abs(hinge.lateral) - limit.lateral);
}

export function worstExcess(pose: BodyPose): { readonly limit: JointLimit; readonly degrees: number } {
  return JOINT_LIMITS.map((limit) => ({ limit, degrees: limitExcess(pose, limit) })).reduce((worst, next) => (next.degrees > worst.degrees ? next : worst));
}

function enforceSwing(pose: MutablePose, limit: SwingLimit): void {
  const swing = swingOf(pose, limit);
  if (!swing || swing.angle <= swing.allowed) return;
  const local = add(scale(swing.rest, Math.cos(swing.allowed)), scale(swing.tangent, Math.sin(swing.allowed)));
  turnSubtree(pose, limit.child, limit.pivot, toWorld(frameOf(pose, limit.frame), local));
}

function rotatePoint(pose: MutablePose, joint: Joint, pivot: Joint, axis: Vec3, angle: number): void {
  pose[joint] = add(pose[pivot], rotateAround(sub(pose[joint], pose[pivot]), axis, angle));
}

function enforceHinge(pose: MutablePose, limit: HingeLimit, yielding: boolean): void {
  const parentShare = yielding ? limit.parentShare : 0;
  const before = hingeOf(pose, limit);
  if (!before) return;
  if (Math.abs(before.lateral) > limit.lateral) {
    const lateral = Math.sign(before.lateral) * limit.lateral * DEGREE;
    turnSubtree(pose, limit.child, limit.pivot, add(scale(before.inPlane, Math.cos(lateral)), scale(before.axis, Math.sin(lateral))));
  }
  const hinge = hingeOf(pose, limit);
  if (!hinge) return;
  const clamped = Math.max(limit.min, Math.min(limit.max, hinge.bend));
  const correction = limit.sign * (clamped - hinge.bend) * DEGREE;
  rotateSubtree(pose, limit.child, pose[limit.pivot], hinge.axis, correction * (1 - parentShare));
  rotatePoint(pose, limit.pivot, limit.child, hinge.axis, correction * parentShare);
}

function enforceTurn(pose: MutablePose, limit: TurnLimit): void {
  if (turnExcess(pose, limit) === 0) return;
  turnSubtree(pose, limit.child, limit.pivot, bentWithin(frameOf(pose, limit.frame), bonesOf(pose, limit), limit.side, limit.rooms));
}

function enforceCone(pose: MutablePose, limit: ConeLimit): void {
  const angle = coneAngle(pose, limit);
  if (angle <= limit.halfAngle) return;
  const upper = direction(pose, limit.parent, limit.pivot);
  const lower = direction(pose, limit.pivot, limit.child);
  const sideways = normalize(orthogonalTo(lower, upper));
  const allowed = limit.halfAngle * DEGREE;
  turnSubtree(pose, limit.child, limit.pivot, add(scale(upper, Math.cos(allowed)), scale(sideways, Math.sin(allowed))));
}

function enforced(pose: MutablePose, limits: readonly JointLimit[], yielding: boolean): void {
  limits.forEach((limit) => {
    if (limit.kind === 'swing') enforceSwing(pose, limit);
    else if (limit.kind === 'hinge') enforceHinge(pose, limit, yielding);
    else if (limit.kind === 'turn') enforceTurn(pose, limit);
    else enforceCone(pose, limit);
  });
}

export const enforceLimits = (pose: MutablePose, yielding = false): void => enforced(pose, LIMITS_IN_LINE, yielding);
export const enforceWithTurningHips = (pose: MutablePose): void => enforced(pose, JOINT_LIMITS, false);

export function bentWithinRange(pose: BodyPose): BodyPose {
  const jointed = { ...pose };
  enforceLimits(jointed);
  return jointed;
}

const RANGE_COMES_FIRST = 1;

export function bentNoFurther(pose: BodyPose, than: BodyPose): BodyPose {
  const excess = worstExcess(pose).degrees;
  return excess > RANGE_COMES_FIRST && excess > worstExcess(than).degrees ? bentWithinRange(pose) : pose;
}

function centredOnRest(spec: LimitSpec): JointLimit {
  if (spec.kind !== 'hinge') return spec;
  const { belowRest, aboveRest, ...hinge } = spec;
  const rest = hingeOf(REST_POSE, { ...hinge, min: 0, max: 0 })!.bend;
  return { ...hinge, min: rest - belowRest, max: rest + aboveRest };
}

export const JOINT_LIMITS: readonly JointLimit[] = LIMIT_SPECS.map(centredOnRest);
const LIMITS_IN_LINE: readonly JointLimit[] = JOINT_LIMITS.map((limit) => (limit.kind === 'hinge' && limit.pivot.startsWith('knee') ? { ...limit, lateral: KNEES_IN_LINE } : limit));

export const ANKLES = Object.fromEntries(
  SIDES.map((side) => [side, JOINT_LIMITS.find((limit): limit is HingeLimit => limit.kind === 'hinge' && limit.pivot === `ankle${side}`)!]),
) as Readonly<Record<Side, HingeLimit>>;

export type BendLimit = Exclude<JointLimit, TurnLimit>;
export const BEND_LIMITS: readonly BendLimit[] = JOINT_LIMITS.filter((limit): limit is BendLimit => limit.kind !== 'turn');
