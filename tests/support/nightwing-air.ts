/** @central The air the butterflies are flown through in tests: a real garden of the real world, a visitor who walks into it, and a tall creature made of a few limbs. */
import { type NightwingAir, type NightwingFlock, createNightwingFlock, type Host } from '../../src/engine/life/index.ts';
import { type Block, add, blockOfRod, cross, distanceBetween, normalize, scale, type Vec3 } from '../../src/engine/math/index.ts';
import { buildPlanet, nightwingGardens, nightwingPerches, surfaceRadius, WORLD_SEED } from '../../src/engine/world/index.ts';

export const STEP = 1 / 60;
const planet = buildPlanet(WORLD_SEED);
export const groundRadius = (up: Vec3): number => surfaceRadius(planet, up);
export const GARDEN = nightwingGardens(WORLD_SEED)[0]!;
export const PERCHES = nightwingPerches(GARDEN, groundRadius);
export const EMPTY_AIR: NightwingAir = { groundRadius, holds: () => false, solids: [], scares: [], hosts: [] };

export const newFlock = (): NightwingFlock => createNightwingFlock(PERCHES, 7);
export const visitor: Vec3 = PERCHES[0]!.at;
export const places = (flock: NightwingFlock): readonly Vec3[] => Array.from({ length: flock.count }, (_, index) => flock.placeOf(index));
export const heightOf = (at: Vec3): number => Math.hypot(...at) - groundRadius(normalize(at));

export function creatureBeside(metres: number, drift: Vec3 = [0, 0, 0]): Host {
  const { up, site } = GARDEN;
  const foot = scale(normalize(add(site.centre, scale(site.east, metres))), 1);
  const base = scale(foot, groundRadius(foot));
  const ahead = normalize(cross(up, site.east));
  const at = (high: number, onward: number): Vec3 => add(base, add(scale(up, high), scale(ahead, onward)));
  const limb = (from: Vec3, to: Vec3, radius: number): Block => blockOfRod({ from, to, fromRadius: radius, toRadius: radius });
  const blocks = [limb(at(2, -8), at(34, -8), 1.6), limb(at(2, 10), at(34, 10), 1.6), limb(at(36, -10), at(36, 14), 4), limb(at(38, 14), at(62, 20), 2)];
  return { drift, draws: 170, startles: 50, middle: at(36, 0), reach: 30, blocks: () => blocks };
}

export function fly(flock: NightwingFlock, air: NightwingAir, seconds: number, watch: () => void = () => {}): void {
  for (let step = 0; step < Math.round(seconds / STEP); step++) {
    flock.step(air, STEP);
    watch();
  }
}

export const spreadOf = (flock: NightwingFlock): number => places(flock).reduce((sum, at) => sum + distanceBetween(at, flock.middle()), 0) / flock.count;
