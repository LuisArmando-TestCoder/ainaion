/** @central How a butterfly finds its way round things. When the way ahead is closed it tries rays at ever wider angles from its nose, spread evenly over a sphere by the golden ratio, and takes the first that is open. It tries only a few at a time and goes on from there at its next turn, so no step pays for a whole search; where it found a way it looks first the next time. */
import { anyPerpendicular, cross, type Vec3 } from '../../math/vec3.ts';
import { NIGHTWING_SIGHT } from './plan.ts';

const GOLDEN_TURN = Math.PI * (1 + Math.sqrt(5));

export const SIGHT_RAYS: readonly Vec3[] = Array.from({ length: NIGHTWING_SIGHT.rays }, (_, index) => {
  const along = 1 - (2 * index) / NIGHTWING_SIGHT.rays;
  const aside = Math.sqrt(1 - along * along);
  return [aside * Math.cos(GOLDEN_TURN * index), aside * Math.sin(GOLDEN_TURN * index), along];
});

export interface Looked {
  readonly way?: Vec3;
  readonly until: number;
}

export function clearWay(ahead: Vec3, isOpen: (way: Vec3) => boolean, from = 0, most: number = SIGHT_RAYS.length): Looked {
  const right = anyPerpendicular(ahead);
  const over = cross(ahead, right);
  const until = Math.min(from + most, SIGHT_RAYS.length);
  for (const [x, y, z] of SIGHT_RAYS.slice(from, until)) {
    const way: Vec3 = [right[0] * x + over[0] * y + ahead[0] * z, right[1] * x + over[1] * y + ahead[1] * z, right[2] * x + over[2] * y + ahead[2] * z];
    if (isOpen(way)) return { way, until: from };
  }
  return { until: until % SIGHT_RAYS.length };
}
