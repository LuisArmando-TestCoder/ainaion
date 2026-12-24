/** @central The way a flock takes when it leaves its garden: over the ground from stop to stop and home again. It is laid out once from the stops alone. Nothing that walks the world is known here, so whatever meets a flock on its way meets it by chance. */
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
  return {
    metres: last.starts + last.metres,
    at: (metres) => {
      const { from, to, starts, metres: long } = legs.findLast((leg) => leg.starts <= metres) ?? legs[0]!;
      return normalize(mix(from, to, Math.max(0, Math.min(1, (metres - starts) / long))));
    },
  };
}
