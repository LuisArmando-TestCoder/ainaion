/** @central How a butterfly finds its way round things. When the way ahead is closed it tries rays at ever wider angles from its nose, spread evenly over a sphere by the golden ratio, and takes the first that is open. */
import { anyPerpendicular, cross, type Vec3 } from '../../math/vec3.ts';
import { BUTTERFLY_SIGHT } from './plan.ts';

const GOLDEN_TURN = Math.PI * (1 + Math.sqrt(5));

export const SIGHT_RAYS: readonly Vec3[] = Array.from({ length: BUTTERFLY_SIGHT.rays }, (_, index) => {
  const along = 1 - (2 * index) / BUTTERFLY_SIGHT.rays;
  const aside = Math.sqrt(1 - along * along);
  return [aside * Math.cos(GOLDEN_TURN * index), aside * Math.sin(GOLDEN_TURN * index), along];
});

export function clearWay(ahead: Vec3, isOpen: (way: Vec3) => boolean): Vec3 | undefined {
  if (isOpen(ahead)) return undefined;
  const right = anyPerpendicular(ahead);
  const over = cross(ahead, right);
  for (const [x, y, z] of SIGHT_RAYS) {
    const way: Vec3 = [right[0] * x + over[0] * y + ahead[0] * z, right[1] * x + over[1] * y + ahead[1] * z, right[2] * x + over[2] * y + ahead[2] * z];
    if (isOpen(way)) return way;
  }
  return undefined;
}
