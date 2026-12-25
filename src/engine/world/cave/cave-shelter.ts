/** @central Where the caves are out of the wind. The caves and the white rooms hang above the land rather than under it, so they say so themselves: one place for everything inside, still from a few steps behind the mouth, and one for the throat on the land, where the wind dies away on the way in. */
import { smoothstep } from '../../math/smoothstep.ts';
import { add, scale } from '../../math/vec3.ts';
import type { ShelteredPlace } from '../shelter.ts';
import { CAVE_MOUTH, moundRock } from './cave-mouth.ts';
import type { CaveSpace } from './cave-space.ts';
import type { CaveShape } from './cave-shape.ts';

export const CAVE_SHELTER = { throatReach: 8, blowsUntil: -2.6, stillFrom: -0.6, underRock: 1.9, roomToSpare: 150 } as const;

export function caveShelters(space: CaveSpace, { bounds }: CaveShape): readonly ShelteredPlace[] {
  const { throatReach, blowsUntil, stillFrom, underRock, roomToSpare } = CAVE_SHELTER;
  const [across, deep] = [Math.max(Math.abs(bounds.min[0]), Math.abs(bounds.max[0])), Math.max(Math.abs(bounds.min[2]), Math.abs(bounds.max[2]))];
  const reach = Math.hypot(across, deep, deep / 2) + roomToSpare;
  return [
    { middle: space.worldOf([0, 0, 0]), reach, shutAt: (position) => (space.holds(position) ? smoothstep(blowsUntil, stillFrom, space.localOf(position)[2]) : 0) },
    {
      middle: add(space.mouthFoot, scale(space.up, CAVE_MOUTH.arch.height / 2)),
      reach: throatReach,
      shutAt: (position) => {
        const [x, y, z] = space.mouthLocalOf(position);
        const isUnder = Math.abs(x) < CAVE_MOUTH.arch.width / 2 && Math.hypot(x, y - CAVE_MOUTH.arch.height / 2, z) < throatReach && z < stillFrom + 4;
        return isUnder ? smoothstep(blowsUntil, stillFrom, z) * smoothstep(0, underRock, moundRock(x, y, z)) : 0;
      },
    },
  ];
}
