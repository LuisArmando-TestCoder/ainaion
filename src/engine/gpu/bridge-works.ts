/** @central Lays the bridges of a planet and the road to the greatest of them on a shelf of works, so they are drawn like everything else that people built. A long bridge is cut into slices along its way: only what is in view is drawn, and its fine parts only from near. BRIDGES_SEEN holds how far off each level is still seen. */
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { bridgeMesh, roadPiece } from '../mesh/bridges/index.ts';
import { ballOf, slicedAlong } from '../mesh/measured.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import type { Bridge, BridgeName } from '../world/bridges/index.ts';
import { shelveWorks, type StandingWork, type WorksShelf } from './mountain-works-pass.ts';

export const BRIDGES_SEEN = { slice: 48, fine: 95, road: 130, roadStones: 24, within: { planks: 150, railed: 220, arched: 380, stone: 900, fortress: 2600 } satisfies Readonly<Record<BridgeName, number>> } as const;

function worksOf(bridge: Bridge, seed: number, own: number): readonly StandingWork[] {
  const { foot, up, ahead, aside, level } = bridge;
  const { whole, fine } = bridgeMesh(bridge, seed);
  const standing = (mesh: Float32Array<ArrayBuffer>, within: number): StandingWork => {
    const { middle: [x, y, z], reach } = ballOf(mesh, WORK_VERTEX_FLOATS);
    return { mesh, foot, ahead, own, middle: add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z)))), within, reach };
  };
  return [...slicedAlong(whole, WORK_VERTEX_FLOATS, BRIDGES_SEEN.slice).map((mesh) => standing(mesh, BRIDGES_SEEN.within[level.name])), ...slicedAlong(fine, WORK_VERTEX_FLOATS, BRIDGES_SEEN.slice).map((mesh) => standing(mesh, BRIDGES_SEEN.fine))];
}

function roadWorks(line: readonly Vec3[], seed: number): readonly StandingWork[] {
  const { roadStones, road } = BRIDGES_SEEN;
  return Array.from({ length: Math.ceil((line.length - 1) / roadStones) }, (_, index): StandingWork => {
    const { mesh, foot, ahead } = roadPiece(line.slice(index * roadStones, (index + 1) * roadStones + 1), seed + index);
    return { mesh, foot, ahead, own: 0, middle: foot, within: road, reach: roadStones };
  });
}

export const createBridgeShelf = (device: GPUDevice, bridges: readonly Bridge[], roads: readonly (readonly Vec3[])[], seed: number): WorksShelf =>
  shelveWorks(device, 'bridges', [...bridges.flatMap((bridge, index) => worksOf(bridge, seed + index, index)), ...roads.flatMap((line, index) => roadWorks(line, seed + 100 * index))]);
