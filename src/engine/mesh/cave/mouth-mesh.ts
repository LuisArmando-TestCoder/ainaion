/** @central The outcrop on the land as triangles, dressed like the skin of the caves: the light of the first moss reaches out of its throat, and daylight fades on the way in. */
import { smoothstep } from '../../world/noise.ts';
import type { CaveFloor } from '../../world/cave/cave-floor.ts';
import type { MossTorch } from '../../world/cave/cave-life.ts';
import { CAVE_MOUTH, moundRock, mouthRock } from '../../world/cave/cave-mouth.ts';
import type { CaveShape } from '../../world/cave/cave-shape.ts';
import { dayOn, lightOn, netOver, skinned, type CaveTile } from './cave-mesh.ts';

export const MOUTH_MESH = { voxel: 0.4, spare: 3.2, behindPlane: 1.2, dimsFrom: -5.5, dimsTo: -1.2 } as const;

export function mouthMesh(shape: CaveShape, floor: CaveFloor, moss: readonly MossTorch[]): CaveTile {
  const { voxel, spare } = MOUTH_MESH;
  const { centre, reach, buried } = CAVE_MOUTH;
  const [left, near] = [centre[0] - reach[0] - spare, centre[2] - reach[2] - spare];
  const [across, away] = [Math.ceil((2 * (reach[0] + spare)) / voxel), Math.ceil((2 * (reach[2] + spare)) / voxel)];
  const top = centre[1] + reach[1] + spare;
  const net = netOver((x, z) => ({ rock: mouthRock(shape, x, z), low: -buried, high: top }), left, near, across, away, voxel)!;
  const torches = moss.filter(({ at }) => at[2] < 16);
  return skinned(net, voxel, (at) => at[1] > -buried + voxel && at[1] < top - voxel, (at, normal) => {
    const inThroat = moundRock(at[0], at[1], at[2]) > 0.25 && Math.abs(at[0]) < 4;
    const deep = inThroat ? smoothstep(MOUTH_MESH.dimsFrom, MOUTH_MESH.dimsTo, at[2]) : 0;
    const open = Math.max(0.15, Math.min(1, -Math.min(0, mouthRock(shape, at[0] + normal[0] * 1.4, at[2] + normal[2] * 1.4)(at[1] + normal[1] * 1.4)) / 1.2));
    const light = inThroat ? lightOn(at, normal, torches, floor) : { colour: [0, 0, 0] as const, moss: 0, from: normal };
    return { open, light, day: deep > 0 ? 1 + (dayOn(at, normal, floor) - 1) * deep : 1, depth: deep, square: 0 };
  })!;
}
