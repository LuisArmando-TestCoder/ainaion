/** @central The round a flock drifts over the land: from stop to stop and back to the first, over and over. It is laid out once from the stops alone. Nothing that walks the world is known here, so whatever meets a flock on its way meets it by chance. */
import { distanceBetween, mix, normalize, type Vec3 } from '../../math/vec3.ts';

export interface Journey {
  readonly metres: number;
  readonly at: (metres: number) => Vec3;
}

interface Leg {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly starts: number;
  readonly metres: number;
}

export function createJourney(stops: readonly Vec3[]): Journey {
  const legs = stops.slice(1).reduce<readonly Leg[]>((before, to, index) => {
    const from = stops[index]!;
    const last = before.at(-1);
    return [...before, { from, to, starts: last ? last.starts + last.metres : 0, metres: distanceBetween(from, to) }];
  }, []);
  const last = legs.at(-1)!;
  const whole = last.starts + last.metres;
  return {
    metres: whole,
    at: (metres) => {
      const on = ((metres % whole) + whole) % whole;
      const { from, to, starts, metres: long } = legs.findLast((leg) => leg.starts <= on) ?? legs[0]!;
      return normalize(mix(from, to, (on - starts) / long));
    },
  };
}
