/** @central What keeps a body out of whatever stands in its way, on any ground. A ground answers with one height for each direction, so a wall, a cliff or a place that shuts behind the body is a floor far over its feet, and whoever was set down on such a floor would be thrown up to its top. `isInside` tells such a floor from a step, and `heldOutside` finds where the body stays instead: over the spot it came from, or where it was. It knows no place, only the ground it is given, so walking and falling ask it alike and every new ground is covered without a word. */
import { length, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const ENTERING = { rises: 2 } as const;

export type FloorAt = (at: Vec3) => number;

export const isInside = (floorAt: FloorAt, at: Vec3, feet: number, rises: number = ENTERING.rises): boolean => floorAt(at) > feet + rises;

export function heldOutside(from: Vec3, to: Vec3, isShut: (at: Vec3) => boolean): Vec3 {
  if (!isShut(to)) return to;
  const beside = scale(normalize(from), length(to));
  return isShut(beside) ? from : beside;
}
