/** @central The recipe of the first planet. Everything that makes it that planet and no other is chosen here: its size, its terrain, what is laid over the wild ground and in which order, what the ground is covered with, and how things fall. `FIRST_PLANET_BEFORE_THE_MOUNT` is the same land before the great mountain and the salt flat came; only the giants' road is planned on it. */
import { MOUNT_FORM, MOUNT_GREEN, MOUNT_STRIPES, MOUNT_WARMTH } from '../mount.ts';
import type { PlanetPlan, PlanetRecipe } from '../planet-recipe.ts';
import { SALT_COVER, SALT_LEVEL } from '../salt-flat.ts';
import { CLEARINGS, GARDEN_MESAS } from '../sanctuary-ground.ts';
import { SIERRA_AND_MOUNT } from '../sierra-stripes.ts';
import { SIERRA_STRIPES, SIERRAS } from '../sierra.ts';
import { BIOME, PLANET, TERRAIN } from '../terrain-params.ts';

export const FIRST_PLANET: PlanetRecipe = {
  name: 'first planet',
  shape: PLANET,
  terrain: TERRAIN,
  biome: BIOME,
  landforms: [SIERRAS, MOUNT_FORM, SALT_LEVEL, CLEARINGS, GARDEN_MESAS],
  cover: { bare: [SIERRA_STRIPES, MOUNT_STRIPES], dryness: [MOUNT_GREEN], cold: [MOUNT_WARMTH], salt: [SALT_COVER] },
  mechanics: { gravity: 9.8 },
  hasGardens: true,
  stripes: SIERRA_AND_MOUNT,
};

export const FIRST_PLANET_BEFORE_THE_MOUNT: PlanetRecipe = {
  ...FIRST_PLANET,
  name: 'first planet before the mount',
  landforms: [SIERRAS, CLEARINGS, GARDEN_MESAS],
  cover: { bare: [SIERRA_STRIPES], dryness: [], cold: [], salt: [] },
};

export const firstPlan = (seed: number): PlanetPlan => ({ recipe: FIRST_PLANET, seed });
