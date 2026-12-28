/** @central Where the caves are out of the wind. The caves and the white rooms hang above the land rather than under it, so they say so themselves. */
import type { ShelteredPlace } from '../shelter.ts';
import type { CaveSpace } from './cave-space.ts';
import type { CaveShape } from './cave-shape.ts';

export const CAVE_SHELTER = { roomToSpare: 150 } as const;

export function caveShelter(space: CaveSpace, { bounds }: CaveShape): ShelteredPlace {
  const [across, deep] = [Math.max(Math.abs(bounds.min[0]), Math.abs(bounds.max[0])), Math.max(Math.abs(bounds.min[2]), Math.abs(bounds.max[2]))];
  const reach = Math.hypot(across, deep, deep / 2) + CAVE_SHELTER.roomToSpare;
  return { middle: space.worldOf([0, 0, 0]), reach, isHollow: true, shutAt: (position) => (space.holds(position) ? 1 : 0) };
}
