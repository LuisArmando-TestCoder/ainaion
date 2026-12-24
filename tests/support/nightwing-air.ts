/** @central The air the butterflies are flown through in tests: a real garden of the real world, and a visitor who walks into it. */
import { type NightwingAir, type NightwingFlock, createJourney, createNightwingFlock } from '../../src/engine/life/index.ts';
import { distanceBetween, normalize, type Vec3 } from '../../src/engine/math/index.ts';
import { buildPlanet, nightwingGardens, nightwingPerches, nightwingStops, surfaceRadius, WORLD_SEED } from '../../src/engine/world/index.ts';

export const STEP = 1 / 60;
const planet = buildPlanet(WORLD_SEED);
export const groundRadius = (up: Vec3): number => surfaceRadius(planet, up);
const GARDENS = nightwingGardens(WORLD_SEED);
export const GARDEN = GARDENS[0]!;
export const JOURNEY = createJourney(nightwingStops(GARDEN, GARDENS));
export const PERCHES = nightwingPerches(GARDEN, groundRadius);
export const EMPTY_AIR: NightwingAir = { groundRadius, holds: () => false, solids: [], scares: [] };

export const newFlock = (): NightwingFlock => createNightwingFlock(PERCHES, 7, JOURNEY);
export const visitor: Vec3 = PERCHES[0]!.at;
export const places = (flock: NightwingFlock): readonly Vec3[] => Array.from({ length: flock.count }, (_, index) => flock.placeOf(index));
export const heightOf = (at: Vec3): number => Math.hypot(...at) - groundRadius(normalize(at));

export function fly(flock: NightwingFlock, air: NightwingAir, seconds: number, watch: () => void = () => {}): void {
  for (let step = 0; step < Math.round(seconds / STEP); step++) {
    flock.step(air, STEP);
    watch();
  }
}

export const spreadOf = (flock: NightwingFlock): number => places(flock).reduce((sum, at) => sum + distanceBetween(at, flock.middle()), 0) / flock.count;
