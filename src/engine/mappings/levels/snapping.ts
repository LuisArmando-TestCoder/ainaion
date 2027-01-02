/** @central Where an accepted thing comes to lie. Whoever puts something down points at a spot, and the patch answers with the nearest spot where the whole footing of the thing is on it and clear of what stands there already, however each of them is turned, or with none. Every patch uses this one rule, whether it is a table top, a floor or a wall laid flat. */
import type { Accepted, Accepting, Footing, Patch, Spot } from './accepting.ts';

export type Flat = readonly [ahead: number, across: number];

export interface Taken {
  readonly at: Spot;
  readonly turn: number;
  readonly footing: Footing;
}

export const SNAPPING = { rings: 26, perRing: 6, step: 0.03, roundSides: 12 } as const;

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

const moved = (outline: readonly Flat[], [ahead, across]: Flat): readonly Flat[] => outline.map(([a, b]): Flat => [a + ahead, b + across]);

function widestGap(one: readonly Flat[], other: readonly Flat[]): number {
  return one.reduce((widest, [ax, ay], nth) => {
    const [bx, by] = one[(nth + 1) % one.length]!;
    const long = Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [(by - ay) / long, (ax - bx) / long];
    return Math.max(widest, Math.min(...other.map(([x, y]) => (x - ax) * nx + (y - ay) * ny)));
  }, -Infinity);
}

export const gapBetween = (one: readonly Flat[], other: readonly Flat[]): number => Math.max(widestGap(one, other), widestGap(other, one));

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

export function snapped({ where, limits }: Accepting, { footing }: Pick<Accepted, 'footing'>, wished: Spot, turn = 0, taken: readonly Taken[] = []): Spot | null {
  const own = outlineOf(footing, turn - where.turn);
  const others = taken.map((other) => moved(outlineOf(other.footing, other.turn - where.turn), onPatch(where, other.at)));
  const from = keptOn(where, onPatch(where, wished), own);
  const isFree = (spot: Flat): boolean => {
    const laid = moved(own, spot);
    return isWhollyOn(where, laid) && others.every((other) => gapBetween(laid, other) >= limits.apart);
  };
  if (isFree(from)) return overPatch(where, from);
  const away = ([ahead, across]: Flat): number => Math.hypot(ahead - from[0], across - from[1]);
  for (let ring = 1; ring <= SNAPPING.rings; ring++) {
    const around = Array.from({ length: ring * SNAPPING.perRing }, (_, nth): Flat => {
      const way = (2 * Math.PI * nth) / (ring * SNAPPING.perRing);
      return [from[0] + Math.cos(way) * ring * SNAPPING.step, from[1] + Math.sin(way) * ring * SNAPPING.step];
    });
    const free = around.map((spot) => keptOn(where, spot, own)).filter(isFree);
    if (free.length > 0) return overPatch(where, free.reduce((best, spot) => (away(spot) < away(best) ? spot : best)));
  }
  return null;
}
