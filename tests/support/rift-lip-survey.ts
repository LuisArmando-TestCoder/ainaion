/** @central Takes the survey of the lips of the great rift: skins the stone there as the world does and reads the height of the land over every spot of RIFT_LIPS, in tenths of a metre from the rim. */
import { STONE_LATTICE } from '../../src/engine/mesh/roots/stone-lattice.ts';
import { hurried } from '../../src/engine/math/patience.ts';
import { ROOT_MESH, skinPatchPatiently } from '../../src/engine/mesh/roots/root-mesh.ts';
import { layRootGround, shapeRoots } from '../../src/engine/world/index.ts';
import { GORGE } from '../../src/engine/world/roots/gorge.ts';
import { type Lip, lipSpots, RIFT_LIPS } from '../../src/engine/world/roots/rift-lip.ts';
import { ROOT_STONE } from '../../src/engine/world/roots/root-shape.ts';
import type { Spot } from '../../src/engine/world/roots/root-plan.ts';

export const LIPS = ['west', 'east'] as const satisfies readonly Lip[];

const OVER = 20;
const shape = shapeRoots();

export function surveyLip(lip: Lip): readonly (readonly number[])[] {
  const cube = ROOT_MESH.farVoxel * STONE_LATTICE.cells;
  const { bounds } = ROOT_STONE;
  const [from, to] = RIFT_LIPS[lip];
  const { inward: [near, far], lowest } = RIFT_LIPS;
  const min = [from, GORGE.rim - lowest, near].map((metres, axis) => bounds.min[axis]! + (Math.ceil((metres - bounds.min[axis]!) / cube) - 1) * cube) as unknown as Spot;
  const ground = layRootGround(hurried(skinPatchPatiently({ ...shape, bounds: { min, max: [to + cube, bounds.max[1], far + cube] } }, ROOT_MESH.farVoxel)));
  return lipSpots(lip).map((row) => row.map(({ across, inward }) => {
    const top = ground.topUnder(across, inward, GORGE.rim + OVER, 0) ?? -Infinity;
    return Math.round(Math.max(-lowest, top - GORGE.rim) * 10);
  }));
}
