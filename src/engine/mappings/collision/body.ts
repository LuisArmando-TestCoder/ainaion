/** @central What any thing says of itself so that it can be touched. `outside` gives the metres from a point to the skin, negative within, in the frame of the thing. Two rules hold for every body and for everything made of bodies: the sign is right, and the number is never larger than the truth, so least, most and minus of such numbers obey them too. `within` is the farthest distance that still matters: a body that finds nothing nearer may answer that very number and look no further. `layeredOf` asks layer after layer, rough first: each says by how much the exact skin may `stray` from its own, and the first one farther from its skin than that has settled it. */
import { distanceBetween, type Vec3 } from '../../math/vec3.ts';

export const TOUCHED_BODY = { ballClears: 0.2, asksNoFurther: 1e-6, asksOnlySide: 1e-4 } as const;

export type Outside = (at: Vec3, within: number) => number;

export interface LayeredBody {
  readonly middle: Vec3;
  readonly reach: number;
  readonly outside: Outside;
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

export const isWithin = ({ outside }: Pick<LayeredBody, 'outside'>, at: Vec3): boolean => outside(at, TOUCHED_BODY.asksNoFurther) < 0;
