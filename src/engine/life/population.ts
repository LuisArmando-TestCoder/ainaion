/** @central Where the animals live: one animal, far off, per place the being has been, so that meeting one is rare. Each is bound to its place, so leaving through a portal or by flight leaves it where it was and coming back finds it again. Only the one around the being is brought back when it strays. */
import type { Restore } from '../math/restore.ts';
import { createRng, type Rng } from '../rng/rng.ts';
import { add, anyPerpendicular, distanceBetween, normalize, rotateAround, scale, type Vec3 } from '../math/vec3.ts';
import { createCreature, headOf, stepCreature, type Creature, type World } from './creature.ts';
import type { Terrain } from './pathfinding.ts';
import type { Species } from './species.ts';
import { onSurface } from './surface.ts';

export interface Population {
  readonly step: (world: World, seconds: number, terrain: Terrain) => void;
  readonly creatures: () => readonly Creature[];
  readonly keep: () => Restore;
}

export const HERD = { count: 1, nearest: 45, farthest: 140, strayDistance: 170, placementTries: 8, places: 3 };

interface Herd {
  readonly home: Vec3;
  readonly visited: number;
  readonly creatures: readonly Creature[];
}

function placeNear(centre: Vec3, terrain: Terrain, rng: Rng): Vec3 {
  const up = normalize(centre);
  const candidate = (): Vec3 => {
    const direction = rotateAround(anyPerpendicular(up), up, rng() * 2 * Math.PI);
    return onSurface(terrain, add(centre, scale(direction, HERD.nearest + (HERD.farthest - HERD.nearest) * rng())));
  };
  const tries = Array.from({ length: HERD.placementTries }, candidate);
  return tries.find((point) => Math.hypot(...point) > terrain.waterRadius) ?? tries[0];
}

function headingFrom(at: Vec3, rng: Rng): Vec3 {
  const up = normalize(at);
  return rotateAround(anyPerpendicular(up), up, rng() * 2 * Math.PI);
}

function longestUnvisited(herds: readonly Herd[]): number {
  return herds.reduce((oldest, herd, index) => (herd.visited < herds[oldest].visited ? index : oldest), 0);
}

export function createPopulation(species: Species, seed: number, around: Vec3, terrain: Terrain): Population {
  const rng = createRng(seed);
  const spawn = (index: number, centre: Vec3): Creature => {
    const at = placeNear(centre, terrain, rng);
    return createCreature(species, at, headingFrom(at, rng), terrain, seed + index * 7919);
  };
  const settledAt = (place: number, home: Vec3, visited: number): Herd => ({
    home,
    visited,
    creatures: Array.from({ length: HERD.count }, (_, index) => spawn(place * HERD.count + index, home)),
  });
  let visits = 0;
  let herds: readonly Herd[] = [settledAt(0, around, visits)];
  const herdAround = (stranger: Vec3): number => {
    const near = herds.findIndex((herd) => distanceBetween(herd.home, stranger) < HERD.strayDistance);
    if (near >= 0) {
      return near;
    }
    const place = herds.length < HERD.places ? herds.length : longestUnvisited(herds);
    herds = [...herds.slice(0, place), settledAt(place, stranger, visits), ...herds.slice(place + 1)];
    return place;
  };
  return {
    step: (world, seconds, terrain) => {
      visits += 1;
      const followed = herdAround(world.stranger.position);
      herds = herds.map((herd, place) => {
        const accompanies = place === followed;
        const kept = (creature: Creature, index: number): Creature => {
          const strayed = accompanies && distanceBetween(headOf(creature), world.stranger.position) > HERD.strayDistance;
          return strayed ? spawn(place * HERD.count + index, world.stranger.position) : creature;
        };
        return {
          home: accompanies ? world.stranger.position : herd.home,
          visited: accompanies ? visits : herd.visited,
          creatures: herd.creatures.map((creature, index) => stepCreature(kept(creature, index), world, seconds, terrain)),
        };
      });
    },
    creatures: () => herds.flatMap((herd) => herd.creatures),
    keep: () => {
      const kept = { visits, herds };
      return () => ({ visits, herds } = kept);
    },
  };
}
