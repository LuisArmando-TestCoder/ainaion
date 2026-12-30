/** @central The one kind of equation the core solves. A row looks at two bodies along one line or about one axis, and pushes them until they move against each other as it asks, within a least and a most push. Every contact, joint, limit, muscle and rubbing is made of rows, so there is one solver for all of them. A row with an error to mend mends it like a stiff damped spring, after Erin Catto's soft steps, which stays calm whatever the masses are. */
import { cross, type Vec3 } from '../../math/vec3.ts';
import { applied, type Tensor } from './tensor.ts';

export const FLOATS_PER_BODY = 6;

export interface Heavy {
  readonly slot: number;
  readonly lightness: number;
  readonly ease: Tensor;
}

export interface Row {
  one: number;
  other: number;
  readonly asks: Float64Array;
  readonly moves: Float64Array;
  mass: number;
  pushed: number;
  least: number;
  most: number;
  mends: number;
  stiff: number;
  eases: number;
  isAlwaysSoft: boolean;
}

export interface Softness {
  readonly mendsPerSecond: number;
  readonly stiff: number;
  readonly eases: number;
}

export const RIGID_ROW: Softness = { mendsPerSecond: 0, stiff: 1, eases: 0 };

export const newRow = (): Row => ({ one: 0, other: 0, asks: new Float64Array(12), moves: new Float64Array(12), mass: 0, pushed: 0, least: -Infinity, most: Infinity, mends: 0, stiff: 1, eases: 0, isAlwaysSoft: false });

export function softness(hertz: number, damping: number, seconds: number): Softness {
  if (hertz === 0) return RIGID_ROW;
  const omega = 2 * Math.PI * hertz;
  const [damped, quick] = [2 * damping + seconds * omega, seconds * omega * (2 * damping + seconds * omega)];
  return { mendsPerSecond: omega / damped, stiff: quick / (1 + quick), eases: 1 / (1 + quick) };
}

function weighedRow(row: Row, one: Heavy, other: Heavy): void {
  [row.one, row.other] = [one.slot * FLOATS_PER_BODY, other.slot * FLOATS_PER_BODY];
  const { asks, moves } = row;
  [one, other].forEach(({ lightness, ease }, side) => {
    const from = side * FLOATS_PER_BODY;
    const turned = applied(ease, [asks[from + 3]!, asks[from + 4]!, asks[from + 5]!]);
    for (let axis = 0; axis < 3; axis++) {
      moves[from + axis] = asks[from + axis]! * lightness;
      moves[from + 3 + axis] = turned[axis]!;
    }
  });
  let ease = 0;
  for (let each = 0; each < 12; each++) ease += asks[each]! * moves[each]!;
  row.mass = ease > 0 ? 1 / ease : 0;
}

export function aimAlong(row: Row, one: Heavy, other: Heavy, way: Vec3, armOne: Vec3, armOther: Vec3): void {
  const [twistOne, twistOther] = [cross(armOne, way), cross(armOther, way)];
  for (let axis = 0; axis < 3; axis++) {
    row.asks[axis] = -way[axis]!;
    row.asks[axis + 3] = -twistOne[axis]!;
    row.asks[axis + 6] = way[axis]!;
    row.asks[axis + 9] = twistOther[axis]!;
  }
  weighedRow(row, one, other);
}

export function aimAbout(row: Row, one: Heavy, other: Heavy, axisAbout: Vec3): void {
  for (let axis = 0; axis < 3; axis++) {
    row.asks[axis] = 0;
    row.asks[axis + 3] = -axisAbout[axis]!;
    row.asks[axis + 6] = 0;
    row.asks[axis + 9] = axisAbout[axis]!;
  }
  weighedRow(row, one, other);
}

export const wayOf = ({ asks }: Row): Vec3 => [asks[6]!, asks[7]!, asks[8]!];

export function speedAlong({ one, other, asks }: Row, speeds: Float64Array): number {
  let speed = 0;
  for (let each = 0; each < 6; each++) speed += asks[each]! * speeds[one + each]! + asks[each + 6]! * speeds[other + each]!;
  return speed;
}

function pushBoth({ one, other, moves }: Row, by: number, speeds: Float64Array): void {
  for (let each = 0; each < 6; each++) {
    speeds[one + each]! += moves[each]! * by;
    speeds[other + each]! += moves[each + 6]! * by;
  }
}

export function pushAgain(row: Row, speeds: Float64Array): void {
  pushBoth(row, row.pushed, speeds);
}

export function mendAs(row: Row, error: number, { mendsPerSecond, stiff, eases }: Softness): void {
  [row.mends, row.stiff, row.eases, row.isAlwaysSoft] = [error * mendsPerSecond, stiff, eases, false];
}

export function springAs(row: Row, error: number, soft: Softness): void {
  mendAs(row, error, soft);
  row.isAlwaysSoft = true;
}

export function keepApart(row: Row, gap: number, soft: Softness, quickest: number, seconds: number): void {
  if (gap > 0) [row.mends, row.stiff, row.eases, row.isAlwaysSoft] = [gap / seconds, 1, 0, true];
  else [row.mends, row.stiff, row.eases, row.isAlwaysSoft] = [Math.max(gap * soft.mendsPerSecond, -quickest), soft.stiff, soft.eases, false];
}

export function solveRow(row: Row, speeds: Float64Array, isMending: boolean): void {
  const isSoft = isMending || row.isAlwaysSoft;
  const speed = speedAlong(row, speeds);
  const wanted = isSoft ? row.pushed * (1 - row.eases) - row.mass * row.stiff * (speed + row.mends) : row.pushed - row.mass * speed;
  const pushed = Math.max(row.least, Math.min(row.most, wanted));
  pushBoth(row, pushed - row.pushed, speeds);
  row.pushed = pushed;
}
