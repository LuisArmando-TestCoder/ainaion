/** @central How far any place is from one part of a tree's wood, and which way is out of it. A trunk is told by the rings of its skin, a limb, root or vine by its line and girths. Whoever lets wood grow together or sets a plant on it asks these. */
import type { WoodForm } from '../../mappings/geometry/index.ts';
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';

export interface Nearness {
  readonly metres: number;
  readonly out: Vec3;
  readonly girth: number;
}

interface Box {
  readonly low: Vec3;
  readonly high: Vec3;
}

export interface WoodPart {
  readonly first: number;
  readonly end: number;
  readonly girth: number;
  readonly form: WoodForm;
  readonly box: Box;
  readonly nearnessOf: (at: Vec3, within: number) => Nearness | undefined;
}

const boxOf = (points: readonly Vec3[], wider: number): Box => ({
  low: [0, 1, 2].map((axis) => points.reduce((least, point) => Math.min(least, point[axis]!), Infinity) - wider) as unknown as Vec3,
  high: [0, 1, 2].map((axis) => points.reduce((most, point) => Math.max(most, point[axis]!), -Infinity) + wider) as unknown as Vec3,
});

const isWithin = ({ low, high }: Box, [x, y, z]: Vec3, metres: number): boolean =>
  x > low[0] - metres && x < high[0] + metres && y > low[1] - metres && y < high[1] + metres && z > low[2] - metres && z < high[2] + metres;

export const areClose = (one: WoodPart, other: WoodPart, metres: number): boolean => [0, 1, 2].every((axis) => one.box.low[axis]! < other.box.high[axis]! + metres && other.box.low[axis]! < one.box.high[axis]! + metres);

const RUN = 8;

export function strandPart(points: readonly Vec3[], girths: readonly number[], first: number, end: number, form: WoodForm): WoodPart {
  const girth = girths.reduce((most, own) => Math.max(most, own), 0);
  const box = boxOf(points, girth);
  const pieces = points.slice(1).map((to, piece) => {
    const [from, along] = [points[piece]!, sub(to, points[piece]!)];
    const long = Math.max(1e-9, dot(along, along));
    return { from, along, long, reach: Math.sqrt(long) + Math.max(girths[piece]!, girths[piece + 1]!), girth: girths[piece]!, thickens: girths[piece + 1]! - girths[piece]! };
  });
  const runs = Array.from({ length: Math.ceil(pieces.length / RUN) }, (_, run) => ({ box: boxOf(points.slice(run * RUN, (run + 1) * RUN + 1), girth), pieces: pieces.slice(run * RUN, (run + 1) * RUN) }));
  const nearnessOf = (at: Vec3, within: number): Nearness | undefined => {
    if (!isWithin(box, at, within)) return undefined;
    let [metres, nearest, share]: [number, (typeof pieces)[number] | undefined, number] = [within, undefined, 0];
    for (const run of runs) if (isWithin(run.box, at, metres)) for (const piece of run.pieces) {
      const [x, y, z] = [at[0] - piece.from[0], at[1] - piece.from[1], at[2] - piece.from[2]];
      if (x * x + y * y + z * z > (piece.reach + metres) ** 2) continue;
      const [alongX, alongY, alongZ] = piece.along;
      const here = Math.max(0, Math.min(1, (x * alongX + y * alongY + z * alongZ) / piece.long));
      const away = Math.hypot(x - alongX * here, y - alongY * here, z - alongZ * here) - piece.girth - piece.thickens * here;
      if (away < metres) [metres, nearest, share] = [away, piece, here];
    }
    if (!nearest) return undefined;
    const heart = add(nearest.from, scale(nearest.along, share));
    const out = sub(at, heart);
    return { metres, out: length(out) < 1e-6 ? [0, 1, 0] : normalize(out), girth: nearest.girth + nearest.thickens * share };
  };
  return { first, end, girth, form, box, nearnessOf };
}

type Flat = readonly [x: number, z: number];

function toRing(ring: readonly Vec3[], [x, , z]: Vec3): { readonly metres: number; readonly out: Flat } {
  let [least, isInside, away]: [number, boolean, Flat] = [Infinity, false, [1, 0]];
  for (let column = 0; column < ring.length; column++) {
    const [[ax, , az], [bx, , bz]] = [ring[column]!, ring[(column + 1) % ring.length]!];
    const [alongX, alongZ] = [bx - ax, bz - az];
    const share = Math.max(0, Math.min(1, ((x - ax) * alongX + (z - az) * alongZ) / Math.max(1e-9, alongX * alongX + alongZ * alongZ)));
    const from: Flat = [x - ax - alongX * share, z - az - alongZ * share];
    const metres = Math.hypot(...from);
    if (metres < least) [least, away] = [metres, from];
    if (az > z !== bz > z && x < (alongX * (z - az)) / alongZ + ax) isInside = !isInside;
  }
  const side = (isInside ? -1 : 1) / Math.max(1e-6, least);
  return { metres: isInside ? -least : least, out: [away[0] * side, away[1] * side] };
}

export function trunkPart(rings: readonly (readonly Vec3[])[], girth: number, first: number, end: number, form: WoodForm): WoodPart {
  const box = boxOf(rings.flat(), 0);
  const levels = rings.map((ring) => ring[0]![1]);
  const boxes = rings.slice(1).map((ring, below) => boxOf([...rings[below]!, ...ring], 0));
  const nearnessOf = (at: Vec3, within: number): Nearness | undefined => {
    if (!isWithin(box, at, within)) return undefined;
    const next = levels.findIndex((level) => level > at[1]);
    const over = next < 0 ? levels.length - 1 : Math.max(1, next);
    if (!isWithin(boxes[over - 1]!, at, within)) return undefined;
    const share = Math.max(0, Math.min(1, (at[1] - levels[over - 1]!) / (levels[over]! - levels[over - 1]!)));
    const [below, above] = [toRing(rings[over - 1]!, at), toRing(rings[over]!, at)];
    const metres = below.metres + (above.metres - below.metres) * share;
    if (metres >= within) return undefined;
    return { metres, out: normalize([below.out[0] * (1 - share) + above.out[0] * share, 0, below.out[1] * (1 - share) + above.out[1] * share]), girth };
  };
  return { first, end, girth, form, box, nearnessOf };
}
