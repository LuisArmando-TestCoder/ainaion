/** @central Lays the bridges of a planet and the road to the greatest of them on a shelf of works, so they are drawn like everything else that people built. A long bridge is cut into slices along its way: only what is in view is drawn, its small parts only from near, and the inside of a tower only from close by. A slice is left out only when no part of its ball is in the view that is being drawn, whichever eye that view belongs to. BRIDGES_SEEN holds how far off each level is still seen. */
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { masonryMesh, roadPiece, STONE_ORDER, timberMesh } from '../mesh/bridges/index.ts';
import { ballOf, slicedAlong, slicedBy } from '../mesh/measured.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import { type Bridge, type BridgeName, isMasonry } from '../world/bridges/index.ts';
import { shelveWorks, type StandingWork, type WorksShelf } from './mountain-works-pass.ts';

export const BRIDGES_SEEN = { slice: 48, detail: 600, fine: 95, inside: 60, road: 130, roadStones: 24, within: { planks: 150, railed: 220, arched: 380, stone: 900, fortress: 2600 } satisfies Readonly<Record<BridgeName, number>> } as const;

const alongBridge = (mesh: Float32Array<ArrayBuffer>): readonly Float32Array<ArrayBuffer>[] => slicedAlong(mesh, WORK_VERTEX_FLOATS, BRIDGES_SEEN.slice);
const byTower = (mesh: Float32Array<ArrayBuffer>): readonly Float32Array<ArrayBuffer>[] => slicedBy(mesh, WORK_VERTEX_FLOATS, (at) => Math.floor(mesh[at + WORK_VERTEX_FLOATS - 1]! / STONE_ORDER.length));

function standingOn({ foot, up, ahead, aside }: Bridge, mesh: Float32Array<ArrayBuffer>, within: number, own: number): StandingWork {
  const { middle: [x, y, z], reach } = ballOf(mesh, WORK_VERTEX_FLOATS);
  return { mesh, foot, ahead, own, middle: add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z)))), within, reach };
}

const timberWorks = (bridge: Bridge, seed: number, own: number): readonly StandingWork[] => alongBridge(timberMesh(bridge, seed)).map((mesh) => standingOn(bridge, mesh, BRIDGES_SEEN.within[bridge.level.name], own));

export function stoneWorks(bridge: Bridge, seed: number, own: number): readonly StandingWork[] {
  const { whole, detail, fine, inside } = masonryMesh(bridge, seed);
  const standing = (slices: readonly Float32Array<ArrayBuffer>[], within: number): readonly StandingWork[] => slices.map((mesh) => standingOn(bridge, mesh, within, own));
  return [...standing(alongBridge(whole), BRIDGES_SEEN.within[bridge.level.name]), ...standing(alongBridge(detail), BRIDGES_SEEN.detail), ...standing(alongBridge(fine), BRIDGES_SEEN.fine), ...standing(byTower(inside), BRIDGES_SEEN.inside)];
}

function roadWorks(line: readonly Vec3[], seed: number): readonly StandingWork[] {
  const { roadStones, road } = BRIDGES_SEEN;
  return Array.from({ length: Math.ceil((line.length - 1) / roadStones) }, (_, index): StandingWork => {
    const { mesh, foot, ahead } = roadPiece(line.slice(index * roadStones, (index + 1) * roadStones + 1), seed + index);
    return { mesh, foot, ahead, own: 0, middle: foot, within: road, reach: roadStones };
  });
}

type Roads = readonly (readonly Vec3[])[];

export interface BridgeShelf extends WorksShelf {
  readonly layRoads: (roads: Roads) => void;
}

export function createBridgeShelf(device: GPUDevice, bridges: readonly Bridge[], roads: Roads, seed: number): BridgeShelf {
  const timber = bridges.filter((bridge) => !isMasonry(bridge)).flatMap((bridge, index) => timberWorks(bridge, seed + index, index));
  const laid = (lines: Roads): readonly StandingWork[] => lines.flatMap((line, index) => roadWorks(line, seed + 100 * index));
  const shelf = shelveWorks(device, 'bridges', [...timber, ...laid(roads)]);
  return { ...shelf, layRoads: (lines) => shelf.relay(timber.length, laid(lines)) };
}

export const createMasonryShelf = (device: GPUDevice, bridges: readonly Bridge[], seed: number): WorksShelf => shelveWorks(device, 'stone bridges', bridges.filter(isMasonry).flatMap((bridge, index) => stoneWorks(bridge, seed + index, index)));
