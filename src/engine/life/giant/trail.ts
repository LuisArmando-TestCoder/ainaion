/** @central The ground the two giants walk over, lap after lap. Nothing may grow there, so a foot never comes down on a tree: whoever plants asks `keepsOffTrail` first. Both giants are asked about at once, since the second walks the mirror image of the first. */
import { dot, type Vec3 } from '../../math/vec3.ts';
import { clearanceMetres, type Route } from './route.ts';

export const GIANT_TRAIL = { every: 4 } as const;

export function keepsOffTrail(route: Route, planetRadius: number): (direction: Vec3, metres: number) => boolean {
  const count = Math.ceil(route.metres / GIANT_TRAIL.every);
  const places = Array.from({ length: count }, (_, index) => route.at((index / count) * route.metres).up);
  return (direction, metres) => {
    const nearest = Math.cos((clearanceMetres + metres) / planetRadius);
    return places.every((up) => Math.abs(dot(up, direction)) < nearest);
  };
}
