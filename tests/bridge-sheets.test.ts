/** @central No two faces of a bridge of stone lie in one plane over the same place, where the eye would see now one of them and now the other, shaking as it moves. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/index.ts';
import { masonryMesh } from '../src/engine/mesh/bridges/index.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { columnsOf, isMasonry, masonryPlan } from '../src/engine/world/bridges/index.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const APART = 0.01;
const CELL = 1;
const SMALLEST = 0.01;

interface Sheet {
  readonly corners: readonly Vec3[];
  readonly up: number;
}

const sideOf = ([ax, , az]: Vec3, [bx, , bz]: Vec3, x: number, z: number): number => (bx - ax) * (z - az) - (bz - az) * (x - ax);
const spotOf = ({ corners }: Sheet, shares: readonly number[]): Vec3 => [0, 1, 2].map((axis) => corners.reduce((sum, corner, index) => sum + corner[axis]! * shares[index]!, 0)) as unknown as Vec3;
const PROBES = [[1 / 3, 1 / 3, 1 / 3], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8], [0.45, 0.45, 0.1], [0.45, 0.1, 0.45], [0.1, 0.45, 0.45]];
const covers = ({ corners }: Sheet, x: number, z: number): boolean => {
  const sides = corners.map((corner, index) => sideOf(corner, corners[(index + 1) % 3]!, x, z));
  return sides.every((side) => side > 1e-3) || sides.every((side) => side < -1e-3);
};

function levelSheets(mesh: Float32Array): readonly Sheet[] {
  return Array.from({ length: mesh.length / (3 * WORK_VERTEX_FLOATS) }, (_, index): Sheet => {
    const first = index * 3 * WORK_VERTEX_FLOATS;
    return { corners: [0, 1, 2].map((corner) => [...mesh.subarray(first + corner * WORK_VERTEX_FLOATS, first + corner * WORK_VERTEX_FLOATS + 3)] as unknown as Vec3), up: mesh[first + 4]! };
  }).filter(({ corners, up }) => {
    const heights = corners.map(([, y]) => y);
    const [a, b, [x, , z]] = corners as [Vec3, Vec3, Vec3];
    return Math.abs(up) > 0.99 && Math.max(...heights) - Math.min(...heights) < APART && Math.abs(sideOf(a, b, x, z)) > SMALLEST;
  });
}

function shelved(sheets: readonly Sheet[]): ReadonlyMap<string, readonly Sheet[]> {
  const shelves = new Map<string, Sheet[]>();
  sheets.forEach((sheet) => {
    const [low, high] = [Math.min, Math.max].map((pick) => [0, 2].map((axis) => Math.floor(pick(...sheet.corners.map((corner) => corner[axis]!)) / CELL)));
    for (let x = low![0]!; x <= high![0]!; x++) for (let z = low![1]!; z <= high![1]!; z++) shelves.set(`${x},${z}`, [...(shelves.get(`${x},${z}`) ?? []), sheet]);
  });
  return shelves;
}

VOLUNA_OF_THE_WORLD.trails!.bridgesOf(WORLD_SEED).filter(isMasonry).forEach((bridge) => {
  test(`${bridge.level.name} over ${bridge.long.toFixed(0)} m: no two of its level faces share a plane`, () => {
    const columns = columnsOf(masonryPlan(bridge).parts);
    const sheets = Object.values(masonryMesh(bridge, 1)).flatMap(levelSheets);
    const shelves = shelved(sheets);
    const fighting = sheets.flatMap((sheet) => PROBES.flatMap((shares) => {
      const [x, y, z] = spotOf(sheet, shares);
      const before = y + Math.sign(sheet.up) * 2 * APART;
      if (columns.spansAt(x, z).some(({ low, top }) => before > low && before < top)) return [];
      const others = shelves.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)!.filter((other) => other !== sheet && other.up * sheet.up > 0 && Math.abs(other.corners[0]![1] - y) < APART && covers(other, x, z));
      return others.length ? [`${x.toFixed(1)}, ${y.toFixed(2)}, ${z.toFixed(1)} ${sheet.up > 0 ? 'up' : 'down'}`] : [];
    }));
    assert.deepEqual(fighting.slice(0, 40), [], `${fighting.length} faces`);
  });
});
