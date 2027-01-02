/** @central A body that gives way without changing its form, as a bough does in the wind. `shiftAt` says how far a place of the resting body is carried right now, and `most` how far any place of it can be, so a question from farther off is answered by the resting body alone. Nearer, the point is taken back to where it would be at rest, and the resting body is asked there: what is touched moves with what is drawn, by one and the same function. `carries` keeps hold of one place of it: a hand that has taken hold there goes where the place goes. */
import { add, distanceBetween, sub, type Vec3 } from '../../math/vec3.ts';
import { bounded, type LayeredBody } from './body.ts';

export const GIVES_WAY = { settles: 3, restsWithin: 2e-4, slantsBy: 0.7, heldWithin: 0.06 } as const;

export interface Yields {
  readonly farthest: number;
  readonly most: () => number;
  readonly shiftAt: (rest: Vec3) => Vec3;
}

export type CarriedPlace = () => Vec3;
export type Carries = (at: Vec3) => CarriedPlace | undefined;

export interface YieldingBody extends LayeredBody {
  readonly carries: Carries;
}

function restOf(at: Vec3, shiftAt: Yields['shiftAt']): Vec3 {
  let rest = at;
  for (let settled = 0; settled < GIVES_WAY.settles; settled++) {
    const before = rest;
    rest = sub(at, shiftAt(rest));
    if (distanceBetween(rest, before) < GIVES_WAY.restsWithin) break;
  }
  return rest;
}

export function yielding({ middle, reach, outside }: LayeredBody, { farthest, most, shiftAt }: Yields): YieldingBody {
  const body = bounded(middle, reach + farthest, (at, within) => {
    const moves = most();
    const clear = outside(at, within + moves) - moves;
    return clear > within ? clear : Math.max(clear, outside(restOf(at, shiftAt), within / GIVES_WAY.slantsBy) * GIVES_WAY.slantsBy);
  });
  const blown: YieldingBody = {
    ...body,
    reaching: (at, metres) => (outside(at, metres + farthest) <= metres + farthest ? [blown] : []),
    carries: (at) => {
      if (body.outside(at, GIVES_WAY.heldWithin) > GIVES_WAY.heldWithin) return undefined;
      const rest = restOf(at, shiftAt);
      return () => add(rest, shiftAt(rest));
    },
  };
  return blown;
}
