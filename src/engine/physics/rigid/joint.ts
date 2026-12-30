/** @central What holds two bodies together. Every joint holds one point of both in the same place, and the rest is how freely they turn there: `swing` is how far the axis of one may lean away from the axis of the other, `twist` how far one may turn about it. A hinge swings by nothing, a shoulder does both within its limits, and what is fixed does neither. A joint may also `rub`, be `driven` toward a wanted turn as a muscle does it, and break when it is pulled harder than it bears. Where a joint is not equally free all round, as a hip is not, `leans` adds more cones, each saying how far one direction of the other may lean from one of the first. The axis of the other body may lie elsewhere than along the first when they are joined (`otherAxis`), and two joined bodies pass through each other unless the joint says they `touch`. */
import { rotateByQuaternion, type Quaternion } from '../../math/dual-quaternion.ts';
import { joined, turnBetween, undone, unitTurn } from '../../math/quaternion.ts';
import { add, anyPerpendicular, cross, dot, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Body, BodyId } from './body.ts';
import { aimAbout, aimAlong, keepApart, mendAs, newRow, pushAgain, RIGID_ROW, type Row, softness, type Softness, solveRow, springAs } from './row.ts';

export interface Drive {
  readonly toward: Quaternion;
  readonly hertz: number;
  readonly damping: number;
  readonly strongest: number;
}

export interface Lean {
  readonly from: Vec3;
  readonly along: Vec3;
  readonly swing: number;
}

export interface JointPlan {
  readonly one: BodyId;
  readonly other: BodyId;
  readonly at: Vec3;
  readonly axis: Vec3;
  readonly otherAxis?: Vec3;
  readonly swing: number;
  readonly twist: readonly [least: number, most: number];
  readonly leans?: readonly Lean[];
  readonly rubs?: number;
  readonly drive?: Drive;
  readonly bears?: number;
  readonly touch?: boolean;
}

type Held = Pick<JointPlan, 'one' | 'other' | 'at'>;
type HeldAlong = Held & Pick<JointPlan, 'axis'>;

const FREELY: JointPlan['twist'] = [-Infinity, Infinity];
export const pointJoint = (held: Held): JointPlan => ({ ...held, axis: [1, 0, 0], swing: Math.PI, twist: FREELY });
export const hingeJoint = (held: HeldAlong, twist: JointPlan['twist'] = FREELY): JointPlan => ({ ...held, swing: 0, twist });
export const coneJoint = (held: HeldAlong, swing: number, twist: JointPlan['twist']): JointPlan => ({ ...held, swing, twist });
export const fixedJoint = (held: Held): JointPlan => ({ ...held, axis: [1, 0, 0], swing: 0, twist: [0, 0] });

interface JointEnd {
  readonly body: Body;
  readonly at: Vec3;
  readonly turn: Quaternion;
}

interface Leaning {
  readonly from: Vec3;
  readonly along: Vec3;
  readonly swing: number;
  readonly row: Row;
}

export interface Joint {
  readonly plan: JointPlan;
  readonly one: JointEnd;
  readonly other: JointEnd;
  readonly holds: readonly Row[];
  readonly swings: readonly Row[];
  readonly leans: readonly Leaning[];
  readonly twists: readonly Row[];
  readonly drives: readonly Row[];
  readonly rubs: readonly Row[];
  readonly bounds: readonly Row[];
  drive: Drive | undefined;
}

export interface JointAngles {
  readonly swing: number;
  readonly twist: number;
}

const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const rows = (count: number): readonly Row[] => Array.from({ length: count }, newRow);

export function createJoint(plan: JointPlan, one: Body, other: Body): Joint {
  const { at, axis, otherAxis = axis, swing, twist: [least, most], rubs = 0, drive } = plan;
  const end = (body: Body, along: Vec3): JointEnd => ({ body, at: rotateByQuaternion(undone(body.turn), sub(at, body.at)), turn: joined(undone(body.turn), turnBetween([1, 0, 0], along)) });
  const leans = (plan.leans ?? []).map(({ from, along, swing: most }): Leaning => ({ from: rotateByQuaternion(undone(one.turn), from), along: rotateByQuaternion(undone(other.turn), along), swing: most, row: newRow() }));
  const [holds, swings, twists, rubbing] = [rows(3), rows(swing === 0 ? 2 : swing < Math.PI ? 1 : 0), rows(least === most ? 1 : least > -Infinity || most < Infinity ? 2 : 0), rows(rubs > 0 ? 3 : 0)];
  return { plan, one: end(one, axis), other: end(other, otherAxis), holds, swings, leans, twists, drives: rows(3), rubs: rubbing, bounds: [...rubbing, ...twists, ...leans.map(({ row }) => row), ...swings, ...holds], drive };
}

export const allRows = ({ drives, bounds }: Joint): readonly Row[] => [...drives, ...bounds];

function eachRow({ drives, bounds, drive }: Joint, act: (row: Row) => void): void {
  if (drive) drives.forEach(act);
  bounds.forEach(act);
}

interface Bent {
  readonly from: Quaternion;
  readonly between: Quaternion;
  readonly twist: number;
  readonly leans: Vec3;
}

function shortest([x, y, z, w]: Quaternion): Quaternion {
  return w < 0 ? [-x, -y, -z, -w] : [x, y, z, w];
}

function turnVector([x, y, z, w]: Quaternion): Vec3 {
  const half = Math.sqrt(x * x + y * y + z * z);
  return half < 1e-12 ? [2 * x, 2 * y, 2 * z] : scale([x, y, z], (2 * Math.atan2(half, w)) / half);
}

function bentOf({ one, other }: Joint): Bent {
  const from = joined(one.body.turn, one.turn);
  const between = shortest(joined(undone(from), joined(other.body.turn, other.turn)));
  const [x, , , w] = between;
  const untwisted = unitTurn([-x, 0, 0, w]);
  return { from, between, twist: 2 * Math.atan2(x, w), leans: turnVector(shortest(joined(between, untwisted))) };
}

export function anglesOf(joint: Joint): JointAngles {
  const { twist, leans: [, y, z] } = bentOf(joint);
  return { swing: Math.hypot(y, z), twist };
}

function aimHolds({ one, other, holds }: Joint, soft: Softness): void {
  const [armOne, armOther] = [rotateByQuaternion(one.body.turn, one.at), rotateByQuaternion(other.body.turn, other.at)];
  const apart = sub(add(other.body.at, armOther), add(one.body.at, armOne));
  holds.forEach((row, axis) => {
    aimAlong(row, one.body, other.body, AXES[axis]!, armOne, armOther);
    mendAs(row, apart[axis]!, soft);
  });
}

function aimSwings({ one, other, swings, plan: { swing } }: Joint, { from, leans }: Bent, soft: Softness, seconds: number): void {
  if (swing === 0) {
    swings.forEach((row, index) => {
      aimAbout(row, one.body, other.body, rotateByQuaternion(from, AXES[index + 1]!));
      mendAs(row, leans[index + 1]!, soft);
    });
    return;
  }
  const far = Math.hypot(leans[1], leans[2]);
  swings.forEach((row) => {
    const about: Vec3 = far > 1e-9 ? [0, -leans[1] / far, -leans[2] / far] : [0, 1, 0];
    aimAbout(row, one.body, other.body, rotateByQuaternion(from, about));
    row.least = 0;
    keepApart(row, swing - far, soft, Infinity, seconds);
  });
}

function aimLeans({ one, other, leans }: Joint, soft: Softness, seconds: number): void {
  leans.forEach(({ from, along, swing, row }) => {
    const [still, leaning] = [rotateByQuaternion(one.body.turn, from), rotateByQuaternion(other.body.turn, along)];
    const back = cross(leaning, still);
    const sine = length(back);
    aimAbout(row, one.body, other.body, sine > 1e-9 ? scale(back, 1 / sine) : anyPerpendicular(still));
    row.least = 0;
    keepApart(row, swing - Math.atan2(sine, dot(leaning, still)), soft, Infinity, seconds);
  });
}

function aimTwists({ one, other, twists, plan: { twist: [least, most] } }: Joint, twist: number, soft: Softness, seconds: number): void {
  const along = rotateByQuaternion(other.body.turn, rotateByQuaternion(other.turn, [1, 0, 0]));
  if (least === most) {
    twists.forEach((row) => {
      aimAbout(row, one.body, other.body, along);
      mendAs(row, twist - least, soft);
    });
    return;
  }
  twists.forEach((row, side) => {
    aimAbout(row, one.body, other.body, side === 0 ? along : scale(along, -1));
    row.least = 0;
    keepApart(row, side === 0 ? twist - least : most - twist, soft, Infinity, seconds);
  });
}

function aimDrives({ one, other, drives, drive }: Joint, { from, between }: Bent, seconds: number): void {
  if (!drive) return;
  const off = turnVector(shortest(joined(between, undone(drive.toward))));
  const soft = softness(drive.hertz, drive.damping, seconds);
  drives.forEach((row, axis) => {
    aimAbout(row, one.body, other.body, rotateByQuaternion(from, AXES[axis]!));
    [row.least, row.most] = [-drive.strongest * seconds, drive.strongest * seconds];
    springAs(row, off[axis]!, soft);
  });
}

function aimRubs({ one, other, rubs, plan }: Joint, seconds: number): void {
  const most = (plan.rubs ?? 0) * seconds;
  rubs.forEach((row, axis) => {
    aimAbout(row, one.body, other.body, AXES[axis]!);
    [row.least, row.most] = [-most, most];
    mendAs(row, 0, RIGID_ROW);
  });
}

export function aimJoint(joint: Joint, soft: Softness, seconds: number, speeds: Float64Array): void {
  const bent = bentOf(joint);
  aimHolds(joint, soft);
  aimSwings(joint, bent, soft, seconds);
  aimLeans(joint, soft, seconds);
  aimTwists(joint, bent.twist, soft, seconds);
  aimDrives(joint, bent, seconds);
  aimRubs(joint, seconds);
  eachRow(joint, (row) => pushAgain(row, speeds));
}

export function solveJoint(joint: Joint, speeds: Float64Array, isMending: boolean): void {
  eachRow(joint, (row) => solveRow(row, speeds, isMending));
}

export const pulledWith = ({ holds }: Joint, seconds: number): number => Math.hypot(...holds.map(({ pushed }) => pushed)) / seconds;
