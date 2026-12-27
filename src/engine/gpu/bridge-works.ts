/** @central Lays the bridges of a planet and the road to the greatest of them on a shelf of works, so they are drawn like everything else that people built. A long bridge is cut into slices along its way: only what is in view is drawn, and its fine parts only from near. BRIDGES_SEEN holds how far off each level is still seen. */
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { bridgeMesh, roadPiece } from '../mesh/bridges/index.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import type { Bridge, BridgeName } from '../world/bridges/index.ts';
import { shelveWorks, type StandingWork, type WorksShelf } from './mountain-works-pass.ts';

export const BRIDGES_SEEN = { slice: 48, fine: 95, road: 130, roadStones: 24, within: { planks: 150, railed: 220, arched: 380, stone: 900, fortress: 2600 } satisfies Readonly<Record<BridgeName, number>> } as const;

const CORNERS = 3;
const TRIANGLE = WORK_VERTEX_FLOATS * CORNERS;

function sliced(mesh: Float32Array<ArrayBuffer>, metres: number): readonly Float32Array<ArrayBuffer>[] {
  const slices = new Map<number, number[]>();
  for (let at = 0; at < mesh.length; at += TRIANGLE) {
    const slice = Math.floor((mesh[at]! + mesh[at + WORK_VERTEX_FLOATS]!) / 2 / metres);
    const held = slices.get(slice);
    if (held) held.push(at);
    else slices.set(slice, [at]);
  }
  return [...slices.values()].map((starts) => {
    const part = new Float32Array(starts.length * TRIANGLE);
    starts.forEach((at, index) => part.set(mesh.subarray(at, at + TRIANGLE), index * TRIANGLE));
    return part;
  });
}

function boundsOf(mesh: Float32Array): { readonly centre: Vec3; readonly reach: number } {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let at = 0; at < mesh.length; at += WORK_VERTEX_FLOATS) for (let axis = 0; axis < 3; axis++) {
    low[axis] = Math.min(low[axis]!, mesh[at + axis]!);
    high[axis] = Math.max(high[axis]!, mesh[at + axis]!);
  }
  const half = low.map((value, axis) => (high[axis]! - value) / 2);
  return { centre: low.map((value, axis) => value + half[axis]!) as unknown as Vec3, reach: Math.hypot(...half) };
}

function worksOf(bridge: Bridge, seed: number, own: number): readonly StandingWork[] {
  const { foot, up, ahead, aside, level } = bridge;
  const { whole, fine } = bridgeMesh(bridge, seed);
  const standing = (mesh: Float32Array<ArrayBuffer>, within: number): StandingWork => {
    const { centre: [x, y, z], reach } = boundsOf(mesh);
    return { mesh, foot, ahead, own, middle: add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z)))), within, reach };
  };
  return [...sliced(whole, BRIDGES_SEEN.slice).map((mesh) => standing(mesh, BRIDGES_SEEN.within[level.name])), ...sliced(fine, BRIDGES_SEEN.slice).map((mesh) => standing(mesh, BRIDGES_SEEN.fine))];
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
