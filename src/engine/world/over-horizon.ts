/** @central Tells whether the planet hides a high ball from an eye. The lowest ground anywhere is taken as the horizon, so nothing that could show is ever called hidden. */
import { dot, length, type Vec3 } from '../math/vec3.ts';
import { PLANET } from './terrain-params.ts';

const DEEPEST_GROUND = 12;
const HORIZON = PLANET.radius - DEEPEST_GROUND;

const dipFrom = (distance: number): number => Math.acos(Math.min(1, HORIZON / distance));

export function isOverHorizon(eye: Vec3, centre: Vec3, radius: number): boolean {
  const [away, far] = [length(eye), length(centre)];
  const apart = Math.acos(Math.max(-1, Math.min(1, dot(eye, centre) / (away * far))));
  return apart - Math.asin(Math.min(1, radius / far)) < dipFrom(away) + dipFrom(far + radius);
}
