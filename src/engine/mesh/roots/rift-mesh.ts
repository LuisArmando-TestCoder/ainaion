/** @central The torn outcrop of the rift as triangles, dressed like the skin of the caves. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { Spot } from '../../world/cave/cave-plan.ts';
import { RIFT, riftOnLand } from '../../world/roots/rift.ts';
import { type CaveTile, netOver, skinned } from '../cave/cave-mesh.ts';

export const RIFT_MESH = { voxel: 0.5, spare: 3.4, openAway: 1.4, openOver: 1.2, dimmest: 0.15, door: [5, 9] } as const;

export function riftMesh(): CaveTile {
  const { voxel, spare, openAway, openOver, dimmest } = RIFT_MESH;
  const { mound: { centre, reach }, buried } = RIFT;
  const [left, near] = [centre[0] - reach[0] - spare, centre[2] - reach[2] - spare];
  const [across, away] = [Math.ceil((2 * (reach[0] + spare)) / voxel), Math.ceil((2 * (reach[2] + spare)) / voxel)];
  const top = centre[1] + reach[1] + spare;
  const net = netOver((x, z) => ({ rock: (y) => riftOnLand(x, y, z), low: -buried, high: top }), left, near, across, away, voxel)!;
  const isKept = (at: Spot): boolean => at[1] > -buried + voxel && at[1] < top - voxel;
  return skinned(net, voxel, isKept, (at, normal) => {
    const air = -Math.min(0, riftOnLand(at[0] + normal[0] * openAway, at[1] + normal[1] * openAway, at[2] + normal[2] * openAway));
    return { open: Math.max(dimmest, Math.min(1, air / openOver)), light: { colour: [0, 0, 0], moss: 0, from: normal }, day: 1, depth: 0, square: 0, yields: smoothstep(...RIFT_MESH.door, Math.hypot(...at)) };
  })!;
}
