/** @central The air the butterflies are flown through in tests: a real garden of the real world, a visitor who walks into it, and a tall creature made of a few limbs. */
import { type ButterflyAir, type ButterflyFlock, createButterflyFlock, type Host } from '../../src/engine/life/index.ts';
import { add, cross, distanceBetween, normalize, scale, type Vec3 } from '../../src/engine/math/index.ts';
import { buildPlanet, butterflyGardens, butterflyPerches, surfaceRadius, WORLD_SEED } from '../../src/engine/world/index.ts';

export const STEP = 1 / 60;
const planet = buildPlanet(WORLD_SEED);
export const groundRadius = (up: Vec3): number => surfaceRadius(planet, up);
export const GARDEN = butterflyGardens(WORLD_SEED)[0]!;
export const PERCHES = butterflyPerches(GARDEN, groundRadius);
export const EMPTY_AIR: ButterflyAir = { groundRadius, holds: () => false, rooms: [], scares: [], hosts: [] };

export const newFlock = (): ButterflyFlock => createButterflyFlock(PERCHES, 7);
export const visitor: Vec3 = PERCHES[0]!.at;
export const places = (flock: ButterflyFlock): readonly Vec3[] => Array.from({ length: flock.count }, (_, index) => flock.placeOf(index));
export const heightOf = (at: Vec3): number => Math.hypot(...at) - groundRadius(normalize(at));

export function creatureBeside(metres: number, drift: Vec3 = [0, 0, 0]): Host {
  const { up, site } = GARDEN;
  const foot = scale(normalize(add(site.centre, scale(site.east, metres))), 1);
  const base = scale(foot, groundRadius(foot));
  const ahead = normalize(cross(up, site.east));
  const at = (high: number, onward: number): Vec3 => add(base, add(scale(up, high), scale(ahead, onward)));
  const limb = (from: Vec3, to: Vec3, radius: number): Host['limbs'][number] => ({ from, to, fromRadius: radius, toRadius: radius });
  return { drift, draws: 170, startles: 50, limbs: [limb(at(2, -8), at(34, -8), 1.6), limb(at(2, 10), at(34, 10), 1.6), limb(at(36, -10), at(36, 14), 4), limb(at(38, 14), at(62, 20), 2)] };
}

export function fly(flock: ButterflyFlock, air: ButterflyAir, seconds: number, watch: () => void = () => {}): void {
  for (let step = 0; step < Math.round(seconds / STEP); step++) {
    flock.step(air, STEP);
    watch();
  }
}

export const spreadOf = (flock: ButterflyFlock): number => places(flock).reduce((sum, at) => sum + distanceBetween(at, flock.middle()), 0) / flock.count;
