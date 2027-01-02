/** @central Where an accepted thing comes to lie. Whoever puts something down points at a spot, and the patch answers with the nearest spot where the whole footing of the thing is on it and clear of what stands there already, however each of them is turned, or with none. Things of the patch itself (`taken`) stay `apart` from each other, and what merely stands `beside` it may be touched, as a table is by its chairs. Every patch uses this one rule, whether it is a table top, a floor, a wall laid flat or a whole land: on a patch wider than `wide` the search takes longer steps. */
import type { Accepted, Accepting, Footing, Patch, Spot } from './accepting.ts';

export type Flat = readonly [ahead: number, across: number];

export interface Taken {
  readonly at: Spot;
  readonly turn: number;
  readonly footing: Footing;
}

export const SNAPPING = { rings: 26, perRing: 6, step: 0.03, wide: 6, touch: 1e-6, roundSides: 12 } as const;

export function onPatch({ at, turn }: Patch, [x, , z]: Spot): Flat {
  const [dx, dz] = [x - at[0], z - at[2]];
  return [dx * Math.cos(turn) + dz * Math.sin(turn), dz * Math.cos(turn) - dx * Math.sin(turn)];
}

export function overPatch({ at, tall, turn }: Patch, [ahead, across]: Flat): Spot {
  return [at[0] + ahead * Math.cos(turn) - across * Math.sin(turn), at[1] + tall, at[2] + ahead * Math.sin(turn) + across * Math.cos(turn)];
}

const turned = ([ahead, across]: Flat, turn: number): Flat => [ahead * Math.cos(turn) - across * Math.sin(turn), ahead * Math.sin(turn) + across * Math.cos(turn)];

function outlineOf({ out: [ahead, across], isRound = false }: Footing, turn: number): readonly Flat[] {
  const { roundSides } = SNAPPING;
  if (!isRound) return ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([a, b]) => turned([a * ahead, b * across], turn));
  const over = 1 / Math.cos(Math.PI / roundSides);
  return Array.from({ length: roundSides }, (_, nth): Flat => [over * ahead * Math.cos((2 * Math.PI * nth) / roundSides), over * across * Math.sin((2 * Math.PI * nth) / roundSides)]);
}

interface Edge {
  readonly way: Flat;
  readonly off: number;
}

const along = ([a, b]: Flat, [x, y]: Flat): number => a * x + b * y;

const edgesOf = (outline: readonly Flat[]): readonly Edge[] => outline.map((from, nth) => {
  const to = outline[(nth + 1) % outline.length]!;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const way: Flat = [(to[1] - from[1]) / long, (from[0] - to[0]) / long];
  return { way, off: along(way, from) };
});

const nearestAlong = (way: Flat, outline: readonly Flat[]): number => Math.min(...outline.map((corner) => along(way, corner)));

function gapWhenMoved(one: readonly Flat[], other: readonly Flat[]): (by: Flat) => number {
  const edges = [
    ...edgesOf(one).map(({ way, off }): Edge => ({ way: [-way[0], -way[1]], off: nearestAlong(way, other) - off })),
    ...edgesOf(other).map(({ way, off }): Edge => ({ way, off: nearestAlong(way, one) - off })),
  ];
  return (by) => edges.reduce((widest, { way, off }) => Math.max(widest, off + along(way, by)), -Infinity);
}

function keptOn({ half, deep, isRound = false }: Patch, [ahead, across]: Flat, outline: readonly Flat[]): Flat {
  if (isRound) {
    const reach = Math.max(...outline.map(([a, b]) => Math.hypot(a, b)));
    const share = Math.min(1, Math.max(0, Math.min(half, deep) - reach) / Math.max(1e-9, Math.hypot(ahead, across)));
    return [ahead * share, across * share];
  }
  const [long, wide] = [Math.max(...outline.map(([a]) => a)), Math.max(...outline.map(([, b]) => b))];
  const within = (value: number, room: number): number => (room < 0 ? 0 : Math.max(-room, Math.min(room, value)));
  return [within(ahead, deep - long), within(across, half - wide)];
}

const isWhollyOn = ({ half, deep, isRound = false }: Patch, outline: readonly Flat[]): boolean => outline.every(([a, b]) => (isRound ? Math.hypot(a, b) <= Math.min(half, deep) + 1e-6 : Math.abs(a) <= deep + 1e-6 && Math.abs(b) <= half + 1e-6));

export function snapped({ where, limits }: Accepting, { footing }: Pick<Accepted, 'footing'>, wished: Spot, turn = 0, taken: readonly Taken[] = [], beside: readonly Taken[] = []): Spot | null {
  const own = outlineOf(footing, turn - where.turn);
  const gapsTo = (things: readonly Taken[]): readonly ((by: Flat) => number)[] => things.map((other) => {
    const [ahead, across] = onPatch(where, other.at);
    return gapWhenMoved(own, outlineOf(other.footing, other.turn - where.turn).map(([a, b]): Flat => [a + ahead, b + across]));
  });
  const [toOthers, toNeighbours] = [gapsTo(taken), gapsTo(beside)];
  const from = keptOn(where, onPatch(where, wished), own);
  const isFree = (spot: Flat): boolean => toOthers.every((gapAt) => gapAt(spot) >= limits.apart) && toNeighbours.every((gapAt) => gapAt(spot) >= -SNAPPING.touch);
  if (!isWhollyOn(where, own.map(([a, b]): Flat => [a + from[0], b + from[1]]))) return null;
  if (isFree(from)) return overPatch(where, from);
  const step = SNAPPING.step * Math.max(1, where.half / SNAPPING.wide, where.deep / SNAPPING.wide);
  const away = ([ahead, across]: Flat): number => Math.hypot(ahead - from[0], across - from[1]);
  const beyond = 2 * (where.deep + where.half);
  const [one, opposite] = [keptOn(where, [-beyond, -beyond], own), keptOn(where, [beyond, beyond], own)];
  const rings = Math.min(SNAPPING.rings, Math.ceil(Math.hypot(opposite[0] - one[0], opposite[1] - one[1]) / step));
  for (let ring = 1; ring <= rings; ring++) {
    const around = Array.from({ length: ring * SNAPPING.perRing }, (_, nth): Flat => {
      const way = (2 * Math.PI * nth) / (ring * SNAPPING.perRing);
      return [from[0] + Math.cos(way) * ring * step, from[1] + Math.sin(way) * ring * step];
    });
    const free = around.map((spot) => keptOn(where, spot, own)).filter(isFree);
    if (free.length > 0) return overPatch(where, free.reduce((best, spot) => (away(spot) < away(best) ? spot : best)));
  }
  return null;
}
