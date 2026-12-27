/** @central What a pair of eyes among the stone roots needs to know: where it is there, and where the being stands. */
import type { Vec3 } from '../../math/vec3.ts';
import type { ShelteredPlace } from '../shelter.ts';
import type { Carving } from './carving.ts';
import { ROOT_STONE } from './root-shape.ts';
import { ROOT_SPACE, type RootSpace } from './root-space.ts';
import type { Spot } from './root-plan.ts';

export interface RootsSeen {
  readonly eye: Spot;
  readonly being: Spot;
}

export interface RootsView {
  readonly space: RootSpace;
  readonly carving: Carving;
  readonly seenFrom: (eye: Vec3, being: Vec3) => RootsSeen | undefined;
}

export const createRootsView = (space: RootSpace, carving: Carving): RootsView => ({
  space,
  carving,
  seenFrom: (eye, being) => (space.holds(eye) ? { eye: space.localOf(eye), being: space.localOf(being) } : undefined),
});

export const ROOTS_SHELTER = { shuts: 0.8 } as const;

export function rootsShelter(space: RootSpace): ShelteredPlace {
  const { min, max } = ROOT_STONE.bounds;
  const reach = Math.hypot(...[0, 1, 2].map((axis) => Math.max(Math.abs(min[axis]!), Math.abs(max[axis]!)))) + ROOT_SPACE.room;
  return { middle: space.worldOf([0, 0, 0]), reach, shutAt: (position) => (space.holds(position) ? ROOTS_SHELTER.shuts : 0) };
}
