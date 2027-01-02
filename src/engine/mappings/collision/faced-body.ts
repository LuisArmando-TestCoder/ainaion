/** @central A block whose seen sides wear what a craftsman laid on them: panels, mouldings, courses of stone, the swell of a cushion, a row of books. Nobody describes that relief twice: the block is laid by the very function that draws it, the first time somebody is near, and a point is within it when on every seen side the outermost thing drawn over its place lies farther out than it. Where nothing is drawn nothing is felt. Far away the block is a plain box that holds all its relief. */
import { add, normalize, type Vec3 } from '../../math/vec3.ts';
import type { Box } from '../geometry/index.ts';
import { hulled, type LayeredBody, metresPastHull } from './body.ts';
import { metresToTriangle } from './triangles.ts';

export const FACED_BODY = { finest: 0.08, widens: 1.5, looksRound: 3, leans: 0.05, faces: 0.7 } as const;

type Axis = 0 | 1 | 2;
type Take = (corners: readonly Vec3[], normals: Vec3 | readonly Vec3[]) => void;

export interface SeenSide {
  readonly axis: Axis;
  readonly sign: 1 | -1;
}

export interface Dressed {
  readonly box: Box;
  readonly sides: readonly SeenSide[];
  readonly most: number;
  readonly lay: (take: Take) => void;
}

interface Relief {
  readonly covers: (at: Vec3) => boolean;
  readonly nearest: (at: Vec3, within: number) => number;
}

const AXES = [0, 1, 2] as const;
const CORNER = 3;
const TRIANGLE = 3 * CORNER;
const EDGE = 1e-6;

interface Drawn {
  readonly corners: readonly Vec3[];
  readonly facing: Vec3;
}

const isOne = (normals: Vec3 | readonly Vec3[]): normals is Vec3 => typeof normals[0] === 'number';

function drawnBy(lay: Dressed['lay']): readonly Drawn[] {
  const drawn: Drawn[] = [];
  lay((corners, normals) => drawn.push({ corners, facing: isOne(normals) ? normals : normalize(normals.reduce(add)) }));
  return drawn;
}

const trianglesOf = (drawn: readonly Drawn[]): Float64Array => Float64Array.from(drawn.flatMap(({ corners }) => corners.slice(2).flatMap((corner, nth) => [...corners[0]!, ...corners[nth + 1]!, ...corner])));

interface Spread {
  readonly from: readonly [number, number];
  readonly cell: number;
  readonly counts: readonly [number, number];
  readonly held: ReadonlyMap<number, readonly number[]>;
}

function spreadOf(corners: Float64Array, across: Axis, over: Axis): Spread {
  const count = corners.length / TRIANGLE;
  const spanOf = (triangle: number, axis: Axis): readonly [number, number] => {
    const values = [0, 1, 2].map((corner) => corners[triangle * TRIANGLE + corner * CORNER + axis]!);
    return [Math.min(...values), Math.max(...values)];
  };
  const spans = Array.from({ length: count }, (_, triangle) => [spanOf(triangle, across), spanOf(triangle, over)] as const);
  const whole = ([0, 1] as const).map((side) => spans.reduce(([least, most], each) => [Math.min(least, each[side][0]), Math.max(most, each[side][1])] as const, [Infinity, -Infinity] as readonly [number, number])) as unknown as readonly [readonly [number, number], readonly [number, number]];
  const [wide, tall] = whole.map(([least, most]) => most - least) as [number, number];
  const cell = Math.max(FACED_BODY.finest, Math.sqrt((wide * tall) / count) * FACED_BODY.widens);
  const counts = [Math.floor(wide / cell) + 1, Math.floor(tall / cell) + 1] as const;
  const held = new Map<number, number[]>();
  spans.forEach((span, triangle) => {
    const cellsOn = (side: 0 | 1): readonly number[] => span[side].map((at) => Math.floor((at - whole[side][0]) / cell));
    const [[left, right], [foot, head]] = [cellsOn(0), cellsOn(1)];
    for (let row = foot!; row <= head!; row++) for (let column = left!; column <= right!; column++) {
      const key = row * counts[0] + column;
      const known = held.get(key);
      if (known) known.push(triangle * TRIANGLE);
      else held.set(key, [triangle * TRIANGLE]);
    }
  });
  return { from: [whole[0][0], whole[1][0]], cell, counts, held };
}

function reliefOf(corners: Float64Array, { axis, sign }: SeenSide): Relief {
  const [across, over] = AXES.filter((other) => other !== axis) as [Axis, Axis];
  const { from, cell, counts, held } = spreadOf(corners, across, over);
  const standsIn = (first: number, x: number, y: number): number => {
    const [x0, y0] = [corners[first + across]!, corners[first + over]!];
    const [x1, y1] = [corners[first + CORNER + across]! - x0, corners[first + CORNER + over]! - y0];
    const [x2, y2] = [corners[first + 2 * CORNER + across]! - x0, corners[first + 2 * CORNER + over]! - y0];
    const turned = x1 * y2 - x2 * y1;
    if (Math.abs(turned) < EDGE ** 2) return -Infinity;
    const one = ((x - x0) * y2 - (y - y0) * x2) / turned;
    const other = ((y - y0) * x1 - (x - x0) * y1) / turned;
    if (one < -EDGE || other < -EDGE || one + other > 1 + EDGE) return -Infinity;
    const foot = corners[first + axis]!;
    return (foot + (corners[first + CORNER + axis]! - foot) * one + (corners[first + 2 * CORNER + axis]! - foot) * other) * sign;
  };
  const placeOf = (at: Vec3): readonly [number, number] => [(at[across] - from[0]) / cell, (at[over] - from[1]) / cell];
  return {
    covers: (at) => {
      const [column, row] = [Math.floor((at[across] - from[0]) / cell), Math.floor((at[over] - from[1]) / cell)];
      if (column < 0 || row < 0 || column >= counts[0] || row >= counts[1]) return false;
      for (const first of held.get(row * counts[0] + column) ?? []) if (standsIn(first, at[across], at[over]) >= at[axis] * sign) return true;
      return false;
    },
    nearest: (at, within) => {
      const [x, y] = placeOf(at);
      const [column, row] = [Math.floor(x), Math.floor(y)];
      const toEdge = Math.min(x - column, column + 1 - x, y - row, row + 1 - y) * cell;
      let least = within;
      for (let ring = 0; ring <= FACED_BODY.looksRound; ring++) {
        for (let beside = Math.max(0, row - ring); beside <= Math.min(counts[1] - 1, row + ring); beside++) for (let along = Math.max(0, column - ring); along <= Math.min(counts[0] - 1, column + ring); along++) {
          if (Math.max(Math.abs(beside - row), Math.abs(along - column)) !== ring) continue;
          for (const first of held.get(beside * counts[0] + along) ?? []) least = Math.min(least, metresToTriangle(corners, at[0], at[1], at[2], first, first + CORNER, first + 2 * CORNER));
        }
        if (toEdge + ring * cell >= least) return least;
      }
      return Math.min(least, toEdge + FACED_BODY.looksRound * cell);
    },
  };
}

const sideOf = ({ low, high }: Box, { axis, sign }: SeenSide): number => (sign < 0 ? low[axis] : high[axis]);
const isSame = (one: SeenSide, other: SeenSide): boolean => one.axis === other.axis && one.sign === other.sign;
const ALL_SIDES: readonly SeenSide[] = AXES.flatMap((axis) => ([-1, 1] as const).map((sign) => ({ axis, sign })));

interface Laid {
  readonly hull: Box;
  readonly worn: readonly (SeenSide & { readonly relief: Relief })[];
  readonly bare: readonly SeenSide[];
  readonly nearest: Relief['nearest'] | undefined;
}

export function facedOf({ box, sides, most, lay }: Dressed): LayeredBody {
  const isSeen = (side: SeenSide): boolean => sides.some((seen) => isSame(seen, side));
  const grownTo = (sign: 1 | -1): Vec3 => AXES.map((axis) => sideOf(box, { axis, sign }) + (isSeen({ axis, sign }) ? sign * most : 0)) as unknown as Vec3;
  const [low, high] = [grownTo(-1), grownTo(1)];
  const pastBare = (bare: readonly SeenSide[], at: Vec3): number => bare.reduce((past, side) => Math.max(past, (at[side.axis] - sideOf(box, side)) * side.sign), -Infinity);
  let laid: Laid | undefined;
  const laidOnce = (): Laid => {
    const drawn = drawnBy(lay);
    const worn = sides.flatMap((side) => {
      const facing = drawn.filter((each) => each.facing[side.axis] * side.sign > FACED_BODY.leans);
      return facing.some((each) => each.facing[side.axis] * side.sign > FACED_BODY.faces) ? [{ ...side, relief: reliefOf(trianglesOf(facing), side) }] : [];
    });
    const bare = ALL_SIDES.filter((side) => !worn.some((seen) => isSame(seen, side)));
    const outermost = ({ axis, sign }: SeenSide): number => drawn.reduce((most, { corners }) => corners.reduce((past, corner) => Math.max(past, corner[axis] * sign), most), -Infinity) * sign;
    const reached = (sign: 1 | -1): Vec3 => AXES.map((axis) => (worn.some((side) => isSame(side, { axis, sign })) ? outermost({ axis, sign }) : sideOf(box, { axis, sign }))) as unknown as Vec3;
    return { hull: { low: reached(-1), high: reached(1) }, worn, bare, nearest: worn[0] && reliefOf(trianglesOf(drawn), worn[0]).nearest };
  };
  return hulled({ low, high }, (at, within) => {
    const far = metresPastHull({ low, high }, at);
    if (far > 0) return far;
    laid ??= laidOnce();
    const { hull, worn, bare, nearest } = laid;
    if (nearest === undefined) return within;
    const past = metresPastHull(hull, at);
    if (past > 0) return past;
    const unseen = pastBare(bare, at);
    const isIn = worn.every(({ relief }) => relief.covers(at));
    const metres = nearest(at, within);
    return !isIn ? metres : -Math.min(metres, Math.abs(unseen));
  });
}
