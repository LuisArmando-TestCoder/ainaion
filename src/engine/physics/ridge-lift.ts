/** @central How much a slope turns the wind upward. Wind that meets rising ground has to climb it, and whatever flies there is carried up with it, less and less the higher it is over the ground. The glider and the boat in the air both ask here, on any ground. */
import { add, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Ground } from './walker.ts';

export const RIDGE_LIFT = { across: 7, fades: 26, most: 3.2, calmUnder: 0.5 } as const;

export function ridgeLift(at: Vec3, wind: Vec3, above: number, land: Pick<Ground, 'under'>): number {
  const speed = length(wind);
  const { across, fades, most, calmUnder } = RIDGE_LIFT;
  if (speed < calmUnder) return 0;
  const along = scale(wind, across / speed);
  const rises = (land.under(normalize(add(at, along))).radius - land.under(normalize(sub(at, along))).radius) / (2 * across);
  return Math.min(most, Math.max(0, rises) * speed * Math.exp(-Math.max(0, above) / fades));
}
