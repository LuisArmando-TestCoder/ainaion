/** @central What a pair of eyes among the stone roots needs to know: where it is there, and where the being stands. `rootsShelter` and `greatCaveShelter` say how still the air is there: some wind still finds its way into the rift, it fades on the way down through the holes, and in the great cave under the deep and in the far caves behind it there is none. */
import { length, type Vec3 } from '../../math/vec3.ts';
import type { ShelteredPlace } from '../shelter.ts';
import type { Carving } from './carving.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { farShareAt } from './far-zone.ts';
import { GREAT_CAVE } from './great-cave.ts';
import { ROOT_STONE } from './root-shape.ts';
import { ROOT_SPACE, type RootSpace } from './root-space.ts';
import type { Spot } from './root-plan.ts';

export interface RootsSeen {
  readonly eye: Spot;
  readonly being: Spot;
  readonly inChord?: number | undefined;
}

export interface RootsView {
  readonly space: RootSpace;
  readonly carving: Carving;
  readonly seenFrom: (eye: Vec3, being: Vec3) => RootsSeen | undefined;
}

const looksDown = (space: RootSpace, eye: Vec3, being: Vec3): boolean => {
  const far = length(eye);
  return far > ROOT_SPACE.radius && far < ROOT_SPACE.radius + ROOT_SPACE.sky && space.holds(being);
};

export const createRootsView = (space: RootSpace, carving: Carving): RootsView => ({
  space,
  carving,
  seenFrom: (eye, being) => (space.holds(eye) || looksDown(space, eye, being) ? { eye: space.localOf(eye), being: space.localOf(being), inChord: space.chord.metresIn(eye) } : undefined),
});

export const ROOTS_SHELTER = { shuts: 0.8, stillUnder: -195 } as const;

const reachOfRoots = (): number => {
  const { min, max } = ROOT_STONE.bounds;
  return Math.hypot(...[0, 1, 2].map((axis) => Math.max(Math.abs(min[axis]!), Math.abs(max[axis]!)))) + ROOT_SPACE.room;
};

export function rootsShelter(space: RootSpace): ShelteredPlace {
  return { middle: space.worldOf([0, 0, 0]), reach: reachOfRoots(), shutAt: (position) => (space.holds(position) ? ROOTS_SHELTER.shuts : 0) };
}

export function greatCaveShelter(space: RootSpace): ShelteredPlace {
  const shutAt = (position: Vec3): number => {
    if (!space.holds(position)) return 0;
    const local = space.localOf(position);
    return Math.max(1 - smoothstep(ROOTS_SHELTER.stillUnder, GREAT_CAVE.under, local[1]), farShareAt(local));
  };
  return { middle: space.worldOf([0, 0, 0]), reach: reachOfRoots(), isHollow: true, shutAt };
}
