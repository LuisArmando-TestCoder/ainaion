import { createRng, type Rng } from '../rng/rng.ts';
import { add, anyPerpendicular, distanceBetween, normalize, rotateAround, scale, type Vec3 } from '../math/vec3.ts';
import { createCreature, headOf, stepCreature, type Creature, type World } from './creature.ts';
import type { Terrain } from './pathfinding.ts';
import type { Species } from './species.ts';
import { onSurface } from './surface.ts';

export interface Population {
  readonly step: (world: World, seconds: number, terrain: Terrain) => void;
  readonly creatures: () => readonly Creature[];
}

export const HERD = { count: 6, nearest: 9, farthest: 26, strayDistance: 70, placementTries: 8 };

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

export function createPopulation(species: Species, seed: number, around: Vec3, terrain: Terrain): Population {
  const rng = createRng(seed);
  const spawn = (index: number, centre: Vec3): Creature => {
    const at = placeNear(centre, terrain, rng);
    return createCreature(species, at, headingFrom(at, rng), terrain, seed + index * 7919);
  };
  let creatures = Array.from({ length: HERD.count }, (_, index) => spawn(index, around));
  return {
    step: (world, seconds, terrain) => {
      creatures = creatures.map((creature, index) => {
        const strayed = distanceBetween(headOf(creature), world.stranger.position) > HERD.strayDistance;
        return stepCreature(strayed ? spawn(index, world.stranger.position) : creature, world, seconds, terrain);
      });
    },
    creatures: () => creatures,
  };
}
