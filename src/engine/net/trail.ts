/** @central Where somebody was a moment ago, by their own clock. The relay looks here to judge a meeting as the one who moved saw it on the screen, and not as it stands by the time the word arrives. It never looks farther back than `most` seconds, so a slow line cannot reach into a past that is long over. */
import { mix, type Vec3 } from '../math/vec3.ts';
import { isAfootIn, placeIn, secondsIn } from './person-wire.ts';

export const PAST_PLACES = { keeps: 16, most: 0.4 } as const;

export interface Trail {
  readonly add: (row: Int32Array) => void;
  readonly afootAt: (seconds: number) => Vec3 | undefined;
}

export function createTrail(): Trail {
  let rows: readonly Int32Array[] = [];
  return {
    add: (row) => {
      const last = rows.at(-1);
      const isAnew = last !== undefined && secondsIn(row) <= secondsIn(last);
      rows = [...(isAnew ? [] : rows), row].slice(-PAST_PLACES.keeps);
    },
    afootAt: (seconds) => {
      const last = rows.at(-1);
      if (!last || !isAfootIn(last)) return undefined;
      const asked = Math.max(seconds, secondsIn(last) - PAST_PLACES.most);
      const next = rows.findIndex((row) => secondsIn(row) >= asked);
      if (next < 0) return placeIn(last);
      const [from, to] = [rows[next - 1], rows[next]!];
      if (!from) return placeIn(to);
      return mix(placeIn(from), placeIn(to), (asked - secondsIn(from)) / (secondsIn(to) - secondsIn(from)));
    },
  };
}
