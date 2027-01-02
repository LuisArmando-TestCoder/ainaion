/** @central The recipe of the first planet. Everything that makes it that planet and no other is chosen here: its size, its terrain, what is laid over the wild ground and in which order, what the ground is covered with, and how things fall. `FIRST_PLANET_BEFORE_THE_MOUNT` is the same land before the great mountain and the salt flat came; only the giants' road is planned on it. */
import type { NightAir } from '../night-light.ts';
import { DAYLIGHT } from '../atmosphere.ts';
import { GRAVITY } from '../../gravity/pull.ts';
import { MOUNT, MOUNT_FORM, MOUNT_GREEN, MOUNT_STRIPES, MOUNT_WARMTH, mountOf } from '../mount.ts';
import { add, normalize, scale, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { SUNNY_MEADOW } from '../meadow-paint.ts';
import type { NamedPlaces, PlanetPlan, PlanetRecipe } from '../planet-recipe.ts';
import { SALT_COVER, SALT_LEVEL, saltView } from '../salt-flat.ts';
import { CLEARINGS, GARDEN_MESAS } from '../sanctuary-ground.ts';
import { SIERRA_AND_MOUNT } from '../sierra-stripes.ts';
import { SIERRA_STRIPES, SIERRAS } from '../sierra.ts';
import { BIOME, PLANET, TERRAIN } from '../terrain-params.ts';

const LOOKS_UP = { mount: 0.2, salt: 0.05 } as const;

const seenFrom = (at: Vec3, toward: Vec3, pitch: number): NamedPlaces[string] => ({ up: at, toward: normalize(tangentPart(toward, at)), pitch });

export function placesOnFirst(seed: number): NamedPlaces {
  const [mount, salt] = [mountOf(seed), saltView(seed)];
  return {
    ...(mount && { mount: seenFrom(normalize(add(mount.up, scale(mount.ahead, MOUNT.approach.to / PLANET.radius))), mount.up, LOOKS_UP.mount) }),
    ...(salt && { salt: seenFrom(salt.at, salt.toward, LOOKS_UP.salt) }),
  };
}

export const FIRST_NIGHT = {
  zenith: [0.0018, 0.006, 0.02],
  horizon: [0.018, 0.034, 0.078],
  blueHour: [0.005, 0.04, 0.13],
  horizonFalls: 0.3,
  underGiant: 0.4,
  far: { metres: 900, most: 0.3 },
  leavesAloft: [60, 260],
} as const satisfies NightAir;

export const FIRST_PLANET: PlanetRecipe = {
  name: 'first planet',
  shape: PLANET,
  terrain: TERRAIN,
  biome: BIOME,
  landforms: [SIERRAS, MOUNT_FORM, SALT_LEVEL, CLEARINGS, GARDEN_MESAS],
  cover: { bare: [SIERRA_STRIPES, MOUNT_STRIPES], dryness: [MOUNT_GREEN], cold: [MOUNT_WARMTH], salt: [SALT_COVER] },
  meadow: SUNNY_MEADOW,
  growsOverSea: 0.25,
  sunlight: DAYLIGHT,
  night: FIRST_NIGHT,
  mechanics: { gravity: GRAVITY },
  hasGardens: true,
  stripes: SIERRA_AND_MOUNT,
  places: placesOnFirst,
};

export const FIRST_PLANET_BEFORE_THE_MOUNT: PlanetRecipe = {
  ...FIRST_PLANET,
  name: 'first planet before the mount',
  landforms: [SIERRAS, CLEARINGS, GARDEN_MESAS],
  cover: { bare: [SIERRA_STRIPES], dryness: [], cold: [], salt: [] },
  places: () => ({}),
};

export const firstPlan = (seed: number): PlanetPlan => ({ recipe: FIRST_PLANET, seed });
