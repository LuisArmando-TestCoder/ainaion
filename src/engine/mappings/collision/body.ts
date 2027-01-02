/** @central What any thing says of itself so that it can be touched. `outside` gives the metres from a point to the skin, negative within, in the frame of the thing. Two rules hold for every body and for everything made of bodies: the sign is right, and the number is never larger than the truth, so least, most and minus of such numbers obey them too. `within` is the farthest distance that still matters: a body that finds nothing nearer may answer that very number and look no further. `layeredOf` asks layer after layer, rough first: each says by how much the exact skin may `stray` from its own, and the first one farther from its skin than that has settled it. */
import { add, distanceBetween, scale, type Vec3 } from '../../math/vec3.ts';

export const TOUCHED_BODY = { ballClears: 0.2, asksNoFurther: 1e-6, asksOnlySide: 1e-4 } as const;

export type Outside = (at: Vec3, within: number) => number;

export interface Hull {
  readonly low: Vec3;
  readonly high: Vec3;
}

export interface LayeredBody {
  readonly middle: Vec3;
  readonly reach: number;
  readonly hull?: Hull;
  readonly outside: Outside;
  readonly reaching?: (at: Vec3, metres: number) => readonly LayeredBody[];
  readonly meets?: (from: Vec3, way: Vec3, reach: number) => number | undefined;
}

export interface CollisionLayer {
  readonly strays: number;
  readonly outside: Outside;
}

export interface Layered {
  readonly middle: Vec3;
  readonly reach: number;
  readonly layers: readonly [CollisionLayer, ...CollisionLayer[]];
}

const towardNought = (metres: number, by: number): number => Math.sign(metres) * Math.max(0, Math.abs(metres) - by);

export function bounded(middle: Vec3, reach: number, outside: (at: Vec3, within: number) => number): LayeredBody {
  return {
    middle,
    reach,
    outside: (at, within) => {
      const beyond = distanceBetween(at, middle) - reach;
      return beyond > Math.min(within, TOUCHED_BODY.ballClears) ? beyond : outside(at, within);
    },
  };
}

export function metresPastHull({ low, high }: Hull, [x, y, z]: Vec3): number {
  const aside = Math.max(0, low[0] - x, x - high[0]);
  const over = Math.max(0, low[1] - y, y - high[1]);
  const ahead = Math.max(0, low[2] - z, z - high[2]);
  return Math.sqrt(aside * aside + over * over + ahead * ahead);
}

export function hulled(hull: Hull, outside: Outside): LayeredBody {
  const { low, high } = hull;
  return {
    middle: scale(add(low, high), 0.5),
    reach: distanceBetween(low, high) / 2,
    hull,
    outside: (at, within) => {
      const beyond = metresPastHull(hull, at);
      return beyond > Math.min(within, TOUCHED_BODY.ballClears) ? beyond : outside(at, within);
    },
  };
}

export function hullRound(spots: readonly Vec3[], by = 0): Hull {
  const ends = (pick: (...metres: readonly number[]) => number, past: number): Vec3 => [0, 1, 2].map((axis) => pick(...spots.map((at) => at[axis]!)) + past) as unknown as Vec3;
  return { low: ends(Math.min, -by), high: ends(Math.max, by) };
}

export function layeredOf({ middle, reach, layers }: Layered): LayeredBody {
  const last = layers.length - 1;
  return bounded(middle, reach, (at, within) => {
    for (const [index, { strays, outside }] of layers.entries()) {
      const metres = outside(at, within + strays);
      if (Math.abs(metres) > strays) return towardNought(metres, strays);
      if (index === last) return metres;
    }
    return Infinity;
  });
}

export const partsReaching = (body: LayeredBody, at: Vec3, metres: number): readonly LayeredBody[] => body.reaching?.(at, metres) ?? (body.outside(at, metres) <= metres ? [body] : []);

export const isWithin = ({ outside }: Pick<LayeredBody, 'outside'>, at: Vec3): boolean => outside(at, TOUCHED_BODY.asksNoFurther) < 0;
