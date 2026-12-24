/** @central The air the butterflies are flown through in tests: open land of the real world, and a visitor who walks into the flock. */
import { createJourney, createNightwingFlock, type NightwingAir, type NightwingFlock } from '../../src/engine/life/index.ts';
import { distanceBetween, normalize, type Vec3 } from '../../src/engine/math/index.ts';
import { buildPlanet, nightCurrentAt, NIGHTWINGS, nightwingRounds, SEA_RADIUS, surfaceRadius, WORLD_SEED } from '../../src/engine/world/index.ts';

export const STEP = 1 / 60;
const planet = buildPlanet(WORLD_SEED);
export const groundRadius = (up: Vec3): number => Math.max(SEA_RADIUS, surfaceRadius(planet, up));
export const JOURNEY = createJourney(nightwingRounds(WORLD_SEED)[0]!.stops);

export function openAir(): NightwingAir {
  let looked = 0;
  const seconds = (): number => (looked += STEP / NIGHTWINGS.each);
  return { groundRadius, holds: () => false, currentAt: (at) => nightCurrentAt(at, seconds()), solids: [], scares: [] };
}

export const newFlock = (metres = 0): NightwingFlock => createNightwingFlock({ count: NIGHTWINGS.each, seed: 7, journey: JOURNEY, metres, groundRadius });
export const places = (flock: NightwingFlock): readonly Vec3[] => Array.from({ length: flock.count }, (_, index) => flock.placeOf(index));
export const heightOf = (at: Vec3): number => Math.hypot(...at) - groundRadius(normalize(at));

export function fly(flock: NightwingFlock, air: NightwingAir, seconds: number, watch: () => void = () => {}): void {
  for (let step = 0; step < Math.round(seconds / STEP); step++) {
    flock.step(air, STEP);
    watch();
  }
}

export const spreadOf = (flock: NightwingFlock): number => places(flock).reduce((sum, at) => sum + distanceBetween(at, flock.middle()), 0) / flock.count;
