/** @central What the light of the planetoid needs to know about a pair of eyes: how open the sky is over them, how much salt lies round them, and how high they stand above the plateau. With it the finish and the midnight look treat the planetoid like any other land. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { LandShares } from '../midnight-look.ts';
import { GORGE, plainAt } from './gorge.ts';
import { MOUTH } from './rift-mouth.ts';
import { SALAR, saltShare } from './salar.ts';
import { ROOT_SPACE } from './root-space.ts';
import { planRoots, type Spot } from './root-plan.ts';
import { distanceBetween } from '../../math/vec3.ts';

export const SURFACE_LIGHT = { opensFrom: 110, opensTo: 14, saltAsWater: 0.7 } as const;

export const ALOFT = [500, 3000] as const;
export const SEEN_UNTIL = MOUTH.closes[1];
export const LAND_CLOSES = { from: 90, until: 480, sooner: { beyond: 300, every: 350, farthest: 1700 }, past: 90, ragged: 70, patch: 110, noise: 1307, fadesOver: 70 } as const;

export const closesAsFrom = (aloft: number, away: number): number => aloft * (1 + Math.max(0, away - LAND_CLOSES.sooner.beyond) / LAND_CLOSES.sooner.every);

export const LAND_CLOSES_FROM = LAND_CLOSES.from / closesAsFrom(1, LAND_CLOSES.sooner.farthest);

export interface SurfaceLight {
  readonly open: number;
  readonly outdoors: number;
  readonly salt: number;
  readonly metresUp: number;
  readonly lands: LandShares;
}

const HOLLOWS = planRoots().hollows;

export const overFilm = ([x, y, z]: Spot, radius: number): Spot => [x, 2 * (radius - ROOT_SPACE.radius) - y, z];

export function surfaceLight(eye: Spot): SurfaceLight {
  const [x, y, z] = eye;
  const { opensFrom, opensTo, saltAsWater } = SURFACE_LIGHT;
  const open = smoothstep(GORGE.rim - opensFrom, GORGE.rim - opensTo, y);
  const outdoors = HOLLOWS.reduce((least, { heart, radius }) => Math.min(least, smoothstep(radius * 0.6, radius * 1.1, distanceBetween(heart, eye))), 1);
  const salt = saltShare(x, z) * smoothstep(GORGE.rim - GORGE.lip, GORGE.rim, y);
  return { open, outdoors: outdoors * (1 - smoothstep(...ALOFT, y - SALAR.level)), salt, metresUp: Math.max(0, y - plainAt(x, z)), lands: { meadow: 1 - salt, water: salt * saltAsWater, snow: salt * (1 - saltAsWater), sand: 0, rock: 0 } };
}
