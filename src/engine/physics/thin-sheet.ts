/** @central How a thin sheet of paper or cloth moves when hands hold it. The sheet is a net of points that hardly stretches, resists shear, is tied to the edge it is sewn in by and wants to stay flat: `droops` is the length at which its own weight bends it, the one number that tells stiff paper from soft cloth, and over `creased` columns beside the sewn edge it bends easily, as a page does at its spine. It falls through air that holds back its broad side and hardly its edge. What it meets is given with every step: points that hold it, round things on either side of it, and a floor it rests on. It is stepped in many small steps with position-based dynamics, always from a state that is never changed, so time can be turned back. SHEET_STEPS holds how finely. A sheet that nothing is sewn to is made with `isSewn` false, `seam` says at which column it is creased, and `meets` lets the one who steps it put every point back where the world allows, at the end of each small step. */
import { cross, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export const SHEET_STEPS = { perStep: 10, sweeps: 2, most: 1 / 30, sidelong: 0.2, looksAhead: 0.1 } as const;

export interface SheetMake {
  readonly columns: number;
  readonly rows: number;
  readonly wide: number;
  readonly tall: number;
  readonly droops: number;
  readonly creased: number;
  readonly shears: number;
  readonly air: number;
  readonly calms: number;
  readonly seam?: number;
  readonly isSewn?: boolean;
}

export interface SheetState {
  readonly at: Float64Array;
  readonly pace: Float64Array;
}

export interface Hold {
  readonly at: Vec3;
  readonly along: Vec3;
  readonly up: Vec3;
  readonly column: number;
  readonly row: number;
  readonly within: number;
  readonly share: number;
  readonly slips: number;
}

export interface RoundThing {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radius: number;
  readonly toSheet: Vec3;
}

export interface SheetSurroundings {
  readonly gravity: Vec3;
  readonly holds: readonly Hold[];
  readonly things: readonly RoundThing[];
  readonly floorAt: (x: number) => number;
  readonly guide: { readonly to: Float64Array; readonly rate: number };
  readonly meets?: (at: Float64Array, before: Float64Array, done: number, seconds: number) => void;
}

export interface Sheet {
  readonly laid: (at: Float64Array) => SheetState;
  readonly step: (state: SheetState, around: SheetSurroundings, seconds: number) => SheetState;
}

interface Threads {
  readonly a: Int32Array;
  readonly b: Int32Array;
  readonly long: Float64Array;
  readonly gives: Float64Array;
}

interface Tethers {
  readonly point: Int32Array;
  readonly to: Int32Array;
  readonly most: Float64Array;
}

interface Folds {
  readonly a: Int32Array;
  readonly b: Int32Array;
  readonly c: Int32Array;
  readonly gives: Float64Array;
}

export const sheetPoint = ({ columns }: Pick<SheetMake, 'columns'>, column: number, row: number): number => row * (columns + 1) + column;
export const sheetPoints = ({ columns, rows }: Pick<SheetMake, 'columns' | 'rows'>): number => (columns + 1) * (rows + 1);

function threadsOf(make: SheetMake, cut: Float64Array): Threads {
  const { columns, rows, shears } = make;
  const point = (column: number, row: number): number => sheetPoint(make, column, row);
  const threads: (readonly [number, number, number, number])[] = [];
  const join = (from: number, column: number, row: number, gives: number): void => {
    if (column < 0 || column > columns || row > rows) return;
    const to = point(column, row);
    threads.push([from, to, Math.hypot(...[0, 1, 2].map((axis) => cut[to * 3 + axis]! - cut[from * 3 + axis]!)), gives]);
  };
  for (let row = 0; row <= rows; row++) for (let column = columns; column >= 0; column--) {
    const from = point(column, row);
    join(from, column + 1, row, 0);
    join(from, column, row + 1, 0);
    join(from, column + 1, row + 1, shears);
    join(from, column - 1, row + 1, shears);
  }
  return { a: Int32Array.from(threads, ([a]) => a), b: Int32Array.from(threads, ([, b]) => b), long: Float64Array.from(threads, ([, , long]) => long), gives: Float64Array.from(threads, ([, , , gives]) => gives) };
}

function tethersOf(make: SheetMake, cut: Float64Array): Tethers {
  const { columns, rows, isSewn = true } = make;
  const apart = (one: number, other: number): number => Math.hypot(...[0, 1, 2].map((axis) => cut[one * 3 + axis]! - cut[other * 3 + axis]!));
  const tethers: (readonly [number, number, number])[] = [];
  for (let row = 0; isSewn && row <= rows; row++) {
    let out = 0;
    for (let column = 1; column <= columns; column++) {
      const point = sheetPoint(make, column, row);
      out += apart(point - 1, point);
      for (const sewn of new Set([0, row, rows])) {
        const to = sheetPoint(make, 0, sewn);
        tethers.push([point, to, Math.hypot(out, apart(to, sheetPoint(make, 0, row)))]);
      }
    }
  }
  return { point: Int32Array.from(tethers, ([point]) => point), to: Int32Array.from(tethers, ([, to]) => to), most: Float64Array.from(tethers, ([, , most]) => most) };
}

function foldsOf(make: SheetMake, pull: number): Folds {
  const { columns, rows, wide, tall, droops, creased, seam = 0 } = make;
  const stiff = pull * droops ** 3;
  const [givesWide, givesTall] = [(wide / columns) ** 4 / stiff, (tall / rows) ** 4 / stiff];
  const point = (column: number, row: number): number => sheetPoint(make, column, row);
  const folds: (readonly [number, number, number, number])[] = [];
  for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
    if (column >= 1 && column < columns) folds.push([point(column - 1, row), point(column, row), point(column + 1, row), givesWide * Math.max(1, creased / Math.max(1, Math.abs(column - seam))) ** 4]);
    if (row >= 1 && row < rows) folds.push([point(column, row - 1), point(column, row), point(column, row + 1), givesTall]);
  }
  return { a: Int32Array.from(folds, ([a]) => a), b: Int32Array.from(folds, ([, b]) => b), c: Int32Array.from(folds, ([, , c]) => c), gives: Float64Array.from(folds, ([, , , gives]) => gives) };
}

interface HeldPoint {
  readonly at: number;
  readonly to: Vec3;
  readonly away: Vec3;
  readonly share: number;
  readonly keeps: number;
}

function heldPoints(make: SheetMake, holds: readonly Hold[]): readonly HeldPoint[] {
  const { columns, rows, wide, tall } = make;
  const [cellWide, cellTall] = [wide / columns, tall / rows];
  return holds.flatMap(({ at, along, up, column, row, within, share, slips }) => {
    const away = normalize(cross(along, up));
    const [aside, high] = [within / cellWide, within / cellTall];
    const near: HeldPoint[] = [];
    for (let j = Math.max(0, Math.ceil(row - high)); j <= Math.min(rows, Math.floor(row + high)); j++) {
      for (let i = Math.max(1, Math.ceil(column - aside)); i <= Math.min(columns, Math.floor(column + aside)); i++) {
        const [x, y] = [(i - column) * cellWide, (j - row) * cellTall];
        const far = Math.hypot(x, y) / within;
        if (far >= 1) continue;
        const to: Vec3 = [at[0] + along[0] * x + up[0] * y, at[1] + along[1] * x + up[1] * y, at[2] + along[2] * x + up[2] * y];
        near.push({ at: sheetPoint(make, i, j) * 3, to, away, share: share * (1 - far ** 4), keeps: 1 - slips });
      }
    }
    return near;
  });
}

function keptByHolds(at: Float64Array, held: readonly HeldPoint[]): void {
  for (const { at: k, to, away, share, keeps } of held) {
    const [x, y, z] = [to[0] - at[k]!, to[1] - at[k + 1]!, to[2] - at[k + 2]!];
    const off = x * away[0] + y * away[1] + z * away[2];
    const [inPlane, through] = [share * keeps, share * (1 - keeps) * off];
    at[k]! += x * inPlane + away[0] * through;
    at[k + 1]! += y * inPlane + away[1] * through;
    at[k + 2]! += z * inPlane + away[2] * through;
  }
}

interface SidedThing {
  readonly from: Vec3;
  readonly run: Vec3;
  readonly long: number;
  readonly square: number;
  readonly out: Vec3;
  readonly near: readonly number[];
}

function sidedThing({ from, to, radius, toSheet }: RoundThing, at: Float64Array): readonly SidedThing[] {
  const run = sub(to, from);
  const long = dot(run, run);
  const out = sub(toSheet, scale(run, dot(toSheet, run) / long));
  if (radius <= 0 || length(out) < SHEET_STEPS.sidelong) return [];
  const [x, y, z] = mix(from, to, 0.5);
  const reach = Math.sqrt(long) / 2 + radius + SHEET_STEPS.looksAhead;
  const near: number[] = [];
  for (let k = 0; k < at.length; k += 3) if ((at[k]! - x) ** 2 + (at[k + 1]! - y) ** 2 + (at[k + 2]! - z) ** 2 < reach * reach) near.push(k);
  return near.length === 0 ? [] : [{ from, run, long, square: radius * radius, out: normalize(out), near }];
}

export function createSheet(make: SheetMake, cut: Float64Array, pull: number): Sheet {
  const { columns, rows, air, calms, isSewn = true } = make;
  const points = sheetPoints(make);
  const threads = threadsOf(make, cut);
  const tethers = tethersOf(make, cut);
  const folds = foldsOf(make, pull);
  const isFixed = (point: number): boolean => isSewn && point % (columns + 1) === 0;
  const free = Float64Array.from({ length: points }, (_, point) => (isFixed(point) ? 0 : 1));

  const pulledTight = (at: Float64Array, perSquare: number): void => {
    const { a, b, long, gives } = threads;
    for (let thread = 0; thread < a.length; thread++) {
      const [i, j] = [a[thread]!, b[thread]!];
      const [wi, wj] = [free[i]!, free[j]!];
      if (wi + wj === 0) continue;
      const [p, q] = [i * 3, j * 3];
      const [x, y, z] = [at[q]! - at[p]!, at[q + 1]! - at[p + 1]!, at[q + 2]! - at[p + 2]!];
      const far = Math.sqrt(x * x + y * y + z * z);
      const share = (far - long[thread]!) / (far * (wi + wj + gives[thread]! * perSquare));
      at[p]! += x * share * wi;
      at[p + 1]! += y * share * wi;
      at[p + 2]! += z * share * wi;
      at[q]! -= x * share * wj;
      at[q + 1]! -= y * share * wj;
      at[q + 2]! -= z * share * wj;
    }
  };
  const tethered = (at: Float64Array): void => {
    const { point, to, most } = tethers;
    for (let tether = 0; tether < point.length; tether++) {
      const [p, q] = [point[tether]! * 3, to[tether]! * 3];
      const [x, y, z] = [at[p]! - at[q]!, at[p + 1]! - at[q + 1]!, at[p + 2]! - at[q + 2]!];
      const square = x * x + y * y + z * z;
      const longest = most[tether]!;
      if (square <= longest * longest) continue;
      const share = longest / Math.sqrt(square);
      at[p] = at[q]! + x * share;
      at[p + 1] = at[q + 1]! + y * share;
      at[p + 2] = at[q + 2]! + z * share;
    }
  };
  const flattened = (at: Float64Array, perSquare: number): void => {
    const { a, b, c, gives } = folds;
    for (let fold = 0; fold < a.length; fold++) {
      const [i, j, k] = [a[fold]!, b[fold]!, c[fold]!];
      const [wi, wj, wk] = [free[i]!, free[j]!, free[k]!];
      const share = 1 / (wi + 4 * wj + wk + gives[fold]! * perSquare);
      for (let axis = 0; axis < 3; axis++) {
        const off = (at[i * 3 + axis]! - 2 * at[j * 3 + axis]! + at[k * 3 + axis]!) * share;
        at[i * 3 + axis]! -= off * wi;
        at[j * 3 + axis]! += 2 * off * wj;
        at[k * 3 + axis]! -= off * wk;
      }
    }
  };
  const slowedByAir = (at: Float64Array, pace: Float64Array, seconds: number): void => {
    const calm = Math.exp(-calms * seconds);
    for (let row = 0; row <= rows; row++) for (let column = Number(isSewn); column <= columns; column++) {
      const k = sheetPoint(make, column, row) * 3;
      const [left, right] = [column > 0 ? k - 3 : k, column < columns ? k + 3 : k];
      const [low, high] = [row > 0 ? k - (columns + 1) * 3 : k, row < rows ? k + (columns + 1) * 3 : k];
      const [ux, uy, uz] = [at[right]! - at[left]!, at[right + 1]! - at[left + 1]!, at[right + 2]! - at[left + 2]!];
      const [vx, vy, vz] = [at[high]! - at[low]!, at[high + 1]! - at[low + 1]!, at[high + 2]! - at[low + 2]!];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const broad = (pace[k]! * nx + pace[k + 1]! * ny + pace[k + 2]! * nz) / size;
      const lost = (broad * (1 - 1 / (1 + air * Math.abs(broad) * seconds))) / size;
      pace[k] = (pace[k]! - nx * lost) * calm;
      pace[k + 1] = (pace[k + 1]! - ny * lost) * calm;
      pace[k + 2] = (pace[k + 2]! - nz * lost) * calm;
    }
  };
  const keptOffThings = (at: Float64Array, things: readonly SidedThing[]): void => {
    for (const { from, run, long, square, out, near } of things) for (const k of near) {
      if (!free[k / 3]) continue;
      const [x, y, z] = [at[k]! - from[0], at[k + 1]! - from[1], at[k + 2]! - from[2]];
      const share = Math.max(0, Math.min(1, (x * run[0] + y * run[1] + z * run[2]) / long));
      const [ax, ay, az] = [x - run[0] * share, y - run[1] * share, z - run[2] * share];
      const far = ax * ax + ay * ay + az * az;
      if (far >= square) continue;
      const over = ax * out[0] + ay * out[1] + az * out[2];
      const rises = Math.sqrt(over * over - far + square) - over;
      at[k]! += out[0] * rises;
      at[k + 1]! += out[1] * rises;
      at[k + 2]! += out[2] * rises;
    }
  };
  const keptOnFloor = (at: Float64Array, floorAt: SheetSurroundings['floorAt']): void => {
    for (let k = 0; k < at.length; k += 3) if (free[k / 3]) at[k + 2] = Math.max(at[k + 2]!, floorAt(at[k]!));
  };

  return {
    laid: (at) => ({ at: Float64Array.from(at), pace: new Float64Array(points * 3) }),
    step: (state, { gravity, holds, things, floorAt, guide, meets }, whole) => {
      const at = Float64Array.from(state.at);
      const pace = Float64Array.from(state.pace);
      const before = new Float64Array(at.length);
      const seconds = Math.min(whole, SHEET_STEPS.most) / SHEET_STEPS.perStep;
      const perSquare = 1 / (seconds * seconds);
      const led = 1 - Math.exp(-guide.rate * seconds);
      const held = heldPoints(make, holds);
      const sided = things.flatMap((thing) => sidedThing(thing, state.at));
      for (let small = 0; small < SHEET_STEPS.perStep; small++) {
        before.set(at);
        slowedByAir(at, pace, seconds);
        for (let k = 0; k < at.length; k++) {
          if (!free[(k / 3) | 0]) continue;
          pace[k]! += gravity[k % 3]! * seconds;
          at[k]! += pace[k]! * seconds;
          at[k]! += (guide.to[k]! - at[k]!) * led;
        }
        keptByHolds(at, held);
        flattened(at, perSquare);
        tethered(at);
        for (let sweep = 0; sweep < SHEET_STEPS.sweeps; sweep++) pulledTight(at, perSquare);
        keptOffThings(at, sided);
        keptOnFloor(at, floorAt);
        meets?.(at, before, (small + 1) / SHEET_STEPS.perStep, seconds);
        for (let k = 0; k < at.length; k++) pace[k] = (at[k]! - before[k]!) / seconds;
      }
      return { at, pace };
    },
  };
}
