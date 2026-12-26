/** @central How far a point is from the paint of a drawing: below zero in the paint, above zero outside it. A ribbon is two painted edges with a thread down its middle; a weave carries a row of small diamonds instead. Where a ribbon passes over another it clears a gap around itself first, so one sees which lies on top. */
import { crossingsOf, type Drawing, type Gem, lengthsOf, type PaintPoint, RIBBON, type Strand } from './strands.ts';

export const PAINT = { line: 0.0125, core: 0.009, bead: 0.03, beadEvery: 0.115, gap: 0.028, gemHeart: 0.5 } as const;

interface Nearest {
  metres: number;
  along: number;
  isPastEnd: boolean;
}

interface Way {
  readonly strand: Strand;
  readonly length: number;
  readonly pieces: Float64Array;
}

const PIECE = 6;

function wayOf(strand: Strand): Way {
  const lengths = lengthsOf(strand.points);
  const pieces = strand.points.slice(1).flatMap((to, index) => {
    const from = strand.points[index]!;
    const metres = lengths[index + 1]! - lengths[index]!;
    return metres > 0 ? [from[0], from[1], (to[0] - from[0]) / metres, (to[1] - from[1]) / metres, lengths[index]!, lengths[index + 1]!] : [];
  });
  return { strand, length: lengths.at(-1)!, pieces: new Float64Array(pieces) };
}

function nearestOn({ strand: { kind }, pieces, length }: Way, [x, y]: PaintPoint, from: number, to: number, best: Nearest): Nearest {
  best.metres = Infinity;
  for (let piece = 0; piece < pieces.length; piece += PIECE) {
    const [start, end] = [pieces[piece + 4]!, pieces[piece + 5]!];
    if (end <= from || start >= to) continue;
    const dx = x - pieces[piece]!;
    const dy = y - pieces[piece + 1]!;
    const ux = pieces[piece + 2]!;
    const uy = pieces[piece + 3]!;
    const reach = dx * ux + dy * uy;
    const low = Math.max(0, from - start);
    const high = Math.min(end, to) - start;
    const held = Math.max(low, Math.min(high, reach));
    const asideX = Math.abs(dx - ux * held);
    const asideY = Math.abs(dy - uy * held);
    const metres = kind === 'weave' ? Math.max(asideX, asideY) : Math.sqrt(asideX * asideX + asideY * asideY);
    if (metres >= best.metres) continue;
    best.metres = metres;
    best.along = start + held;
    best.isPastEnd = (reach < low && from > 0 && start <= from) || (reach > high && to < length && end >= to);
  }
  return best;
}

const threadWithin = ({ kind, half }: Strand, { metres, along }: Nearest): number => {
  if (half < RIBBON.half) return Infinity;
  if (kind === 'knot') return metres - PAINT.core;
  const beside = Math.abs(((along / PAINT.beadEvery + 0.5) % 1) - 0.5) * PAINT.beadEvery;
  return (metres + beside - PAINT.bead) * Math.SQRT1_2;
};

const ribbonPaint = (strand: Strand, near: Nearest): number => Math.min(Math.abs(near.metres - strand.half) - PAINT.line, threadWithin(strand, near));

function gemPaint({ at, radius }: Gem, [x, y]: PaintPoint): { readonly body: number; readonly paint: number } {
  const off = Math.abs(x - at[0]) + Math.abs(y - at[1]);
  const body = (off - radius) * Math.SQRT1_2;
  return { body, paint: Math.min(Math.abs(body) - PAINT.line, (off - radius * PAINT.gemHeart) * Math.SQRT1_2) };
}

export function inkField({ strands, gems }: Drawing): (at: PaintPoint) => number {
  const ways = strands.map(wayOf);
  const bridges = crossingsOf(strands).map(({ over, along, at }) => ({ way: ways[over]!, along, at }));
  const near: Nearest = { metres: 0, along: 0, isPastEnd: false };
  return (at) => {
    let [body, inner] = [Infinity, Infinity];
    for (const way of ways) {
      nearestOn(way, at, 0, Infinity, near);
      body = Math.min(body, near.metres - way.strand.half);
      inner = Math.min(inner, threadWithin(way.strand, near));
    }
    let paint = Math.min(Math.abs(body) - PAINT.line, inner);
    for (const { way, along, at: middle } of bridges) {
      if (Math.abs(at[0] - middle[0]) + Math.abs(at[1] - middle[1]) > RIBBON.bridge * 2) continue;
      nearestOn(way, at, along - RIBBON.bridge, along + RIBBON.bridge, near);
      const outside = near.metres - way.strand.half - PAINT.line - PAINT.gap;
      if (!near.isPastEnd && outside < 0) paint = Math.max(ribbonPaint(way.strand, near), Math.min(paint, -outside));
    }
    for (const gem of gems) {
      const { body: edge, paint: own } = gemPaint(gem, at);
      if (edge < PAINT.line + PAINT.gap) paint = own;
    }
    return paint;
  };
}
