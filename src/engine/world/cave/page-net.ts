/** @central A page that is bent both ways, as hands bend it. Its paper is known at the few points of PAPER_NET, each told by how far it is from the plain curve of its leaf; `bentPaper` carries that smoothly to the finer net the picture is drawn with, so a page whose points are all on the curve is exactly the curve. Every point comes with its place and the way its front looks. A loose double page is one sheet, known at the points of SPREAD_NET from its left edge over the fold to its right; `plainSpread` lays that sheet along the plain curve, and `spreadPaper` carries any shape of it to the same finer net, one half after the other, each from the fold outward. */
import { BOOK } from './book-measures.ts';
import { CURVE_FLOATS, type Curve, PAGE_KNOTS, pagePoint, topCurve } from './page-bend.ts';

export const PAPER_NET = { columns: 16, rows: 18 } as const;
export const PAPER_FLOATS = (PAPER_NET.columns + 1) * (PAPER_NET.rows + 1) * 3;
export const SPREAD_NET = { columns: 16, rows: 9 } as const;
export const SPREAD_FLOATS = (SPREAD_NET.columns + 1) * (SPREAD_NET.rows + 1) * 3;
export const NET_FLOATS = 8;
export const PAPER_NUMBERS = PAGE_KNOTS.length * (PAPER_NET.rows + 1) * NET_FLOATS;

interface Along {
  readonly from: readonly [number, number, number, number];
  readonly share: readonly [number, number, number, number];
}

function smoothlyAlong(place: number, count: number): Along {
  const cell = Math.min(count - 1, Math.floor(place));
  const t = place - cell;
  const within = (at: number): number => Math.max(0, Math.min(count, at));
  return {
    from: [within(cell - 1), cell, cell + 1, within(cell + 2)],
    share: [((2 - t) * t - 1) * t * 0.5, ((3 * t - 5) * t * t + 2) * 0.5, ((4 - 3 * t) * t + 1) * t * 0.5, (t - 1) * t * t * 0.5],
  };
}

const ALONG: readonly Along[] = PAGE_KNOTS.map((share) => smoothlyAlong(share * PAPER_NET.columns, PAPER_NET.columns));

const WIDE = PAGE_KNOTS.length;
const pointAt = (knot: number, row: number): number => (row * WIDE + knot) * NET_FLOATS;

function withFronts(net: Float32Array, toReader: number): Float32Array {
  const { rows } = PAPER_NET;
  for (let row = 0; row <= rows; row++) for (let knot = 0; knot < WIDE; knot++) {
    const between = (before: number, after: number): readonly [number, number, number] => [net[after]! - net[before]!, net[after + 1]! - net[before + 1]!, net[after + 2]! - net[before + 2]!];
    const [ux, uy, uz] = between(pointAt(Math.max(0, knot - 1), row), pointAt(Math.min(WIDE - 1, knot + 1), row));
    const [vx, vy, vz] = between(pointAt(knot, Math.max(0, row - 1)), pointAt(knot, Math.min(rows, row + 1)));
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const size = (Math.hypot(x, y, z) || 1) * toReader;
    net.set([x / size, y / size, z / size], pointAt(knot, row) + 4);
  }
  return net;
}

export function bentPaper(curve: Curve, bends: Float32Array): Float32Array {
  const { columns, rows } = PAPER_NET;
  const net = new Float32Array(PAPER_NUMBERS);
  for (let row = 0; row <= rows; row++) ALONG.forEach(({ from, share }, knot) => {
    const to = pointAt(knot, row);
    net[to] = curve[knot * CURVE_FLOATS]!;
    net[to + 1] = (row / rows - 0.5) * BOOK.page.tall;
    net[to + 2] = curve[knot * CURVE_FLOATS + 1]!;
    from.forEach((column, index) => {
      const bend = (row * (columns + 1) + column) * 3;
      for (let axis = 0; axis < 3; axis++) net[to + axis]! += bends[bend + axis]! * share[index]!;
    });
  });
  return withFronts(net, 1);
}

const FOLD = SPREAD_NET.columns / 2;
export const SPREAD_HALVES = [1, -1] as const;
const SPREAD_ROWS: readonly Along[] = Array.from({ length: PAPER_NET.rows + 1 }, (_, row) => smoothlyAlong((row / PAPER_NET.rows) * SPREAD_NET.rows, SPREAD_NET.rows));
const SPREAD_ALONG: readonly (readonly Along[])[] = SPREAD_HALVES.map((half) => PAGE_KNOTS.map((share) => {
  const { from, share: shares } = smoothlyAlong(share * FOLD, FOLD);
  const [a, b, c, d] = from.map((column) => FOLD + half * column) as [number, number, number, number];
  return { from: [a, b, c, d], share: shares };
}));

export function plainSpread(open: number): Float32Array {
  const { columns, rows } = SPREAD_NET;
  const curve = topCurve(open);
  const across = Array.from({ length: columns + 1 }, (_, column) => {
    const { out, high } = pagePoint(curve, Math.abs(column / FOLD - 1));
    return [Math.sign(column - FOLD) * out, high] as const;
  });
  return Float32Array.from(Array.from({ length: rows + 1 }, (_, row) => across.flatMap(([out, high]) => [out, (row / rows - 0.5) * BOOK.page.tall, high])).flat());
}

function halfSpread(spread: Float32Array, along: readonly Along[], half: number): Float32Array {
  const wide = (SPREAD_NET.columns + 1) * 3;
  const net = new Float32Array(PAPER_NUMBERS);
  SPREAD_ROWS.forEach((up, row) => along.forEach((out, knot) => {
    const to = pointAt(knot, row);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const point = up.from[i]! * wide + out.from[j]! * 3;
      const share = up.share[i]! * out.share[j]!;
      for (let axis = 0; axis < 3; axis++) net[to + axis]! += spread[point + axis]! * share;
    }
  }));
  return withFronts(net, half);
}

export const spreadPaper = (spread: Float32Array): readonly Float32Array[] => SPREAD_HALVES.map((half, which) => halfSpread(spread, SPREAD_ALONG[which]!, half));
