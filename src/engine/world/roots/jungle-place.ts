/** @central What the jungle says to whatever grows in it, as a `Place` (engine/mappings/places). The land as a whole is moist, warm and old. Its edge toward the salt and the clearings is drier and lighter than its heart, and the wind that dwarfs a tree also dries it. */
import { handedDown, type Place } from '../../mappings/places/index.ts';
import { jungleShare, JUNGLE_LAND, windDwarfs } from './jungle.ts';
import type { Spot } from './root-plan.ts';

export const JUNGLE_PLACE = {
  land: { damp: 0.55, steep: 0, shaded: 0.4, rich: 0.5, cold: -0.6, aged: 0.4 },
  edge: { damp: -0.75, shaded: -0.6 },
  wind: { damp: -0.5, shaded: -0.2 },
} as const;

export function junglePlaceAt([x, y, z]: Spot): Place {
  const { land, edge, wind } = JUNGLE_PLACE;
  const outside = 1 - jungleShare(x, z, JUNGLE_LAND.thinsToEdge.flora.trees);
  const blown = (1 - windDwarfs(x, y, z)) / (1 - JUNGLE_LAND.dwarfed);
  return handedDown(land, { damp: edge.damp * outside + wind.damp * blown, shaded: edge.shaded * outside + wind.shaded * blown });
}
