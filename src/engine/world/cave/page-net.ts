/** @central A page that is bent both ways, as hands bend it. Its paper is known at the few points of PAPER_NET, each told by how far it is from the plain curve of its leaf; `bentPaper` carries that smoothly to the finer net the picture is drawn with, so a page whose points are all on the curve is exactly the curve. Every point comes with its place and the way its front looks. */
import { BOOK } from './cave-book.ts';
import { CURVE_FLOATS, type Curve, PAGE_KNOTS } from './page-bend.ts';

export const PAPER_NET = { columns: 16, rows: 18 } as const;
export const PAPER_FLOATS = (PAPER_NET.columns + 1) * (PAPER_NET.rows + 1) * 3;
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

export function bentPaper(curve: Curve, bends: Float32Array): Float32Array {
  const { columns, rows } = PAPER_NET;
  const wide = PAGE_KNOTS.length;
  const net = new Float32Array(PAPER_NUMBERS);
  const pointAt = (knot: number, row: number): number => (row * wide + knot) * NET_FLOATS;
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
  for (let row = 0; row <= rows; row++) for (let knot = 0; knot < wide; knot++) {
    const between = (before: number, after: number): readonly [number, number, number] => [net[after]! - net[before]!, net[after + 1]! - net[before + 1]!, net[after + 2]! - net[before + 2]!];
    const [ux, uy, uz] = between(pointAt(Math.max(0, knot - 1), row), pointAt(Math.min(wide - 1, knot + 1), row));
    const [vx, vy, vz] = between(pointAt(knot, Math.max(0, row - 1)), pointAt(knot, Math.min(rows, row + 1)));
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const size = Math.hypot(x, y, z) || 1;
    net.set([x / size, y / size, z / size], pointAt(knot, row) + 4);
  }
  return net;
}
