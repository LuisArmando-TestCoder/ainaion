import assert from 'node:assert/strict';
import { test } from 'node:test';
import { greedyQuads, GREEDY, type Occupied, type Quad } from '../src/engine/mesh/greedy-mesh.ts';
import { ruinMesh, RUIN_VERTEX_FLOATS } from '../src/engine/mesh/ruin-mesh.ts';
import { RUIN_BLOCKS, ruinCells, ruinOn, RUINS, stoneInCell } from '../src/engine/world/ruins.ts';

const box = (wide: number, tall: number, deep: number): Occupied => (x, y, z) => x >= 0 && x < wide && y >= 0 && y < tall && z >= 0 && z < deep;

function areaOf(quad: Quad): number {
  const [a, b, c] = quad.corners;
  const span = (from: readonly number[], to: readonly number[]): number => Math.abs(to[0]! - from[0]!) + Math.abs(to[1]! - from[1]!) + Math.abs(to[2]! - from[2]!);
  return span(a, b) * span(b, c);
}

function exposedFaces(occupied: Occupied, size: readonly [number, number, number]): number {
  let faces = 0;
  for (let x = 0; x < size[0]; x++) for (let y = 0; y < size[1]; y++) for (let z = 0; z < size[2]; z++) {
    if (!occupied(x, y, z)) continue;
    faces += [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].filter(([dx, dy, dz]) => !occupied(x + dx!, y + dy!, z + dz!)).length;
  }
  return faces;
}

test('one voxel becomes six unit squares', () => {
  const quads = greedyQuads(box(1, 1, 1), [0, 0, 0], [1, 1, 1]);
  assert.equal(quads.length, 6);
  quads.forEach((quad) => assert.equal(areaOf(quad), 1));
});

test('a solid box becomes six rectangles however many voxels it holds', () => {
  const quads = greedyQuads(box(7, 3, 5), [0, 0, 0], [7, 3, 5]);
  assert.equal(quads.length, 6);
  assert.equal(quads.reduce((sum, quad) => sum + areaOf(quad), 0), 2 * (7 * 3 + 3 * 5 + 7 * 5));
});

test('the rectangles cover exactly the faces that touch air, on a shape with holes and steps', () => {
  const shape: Occupied = (x, y, z) => box(12, 6, 4)(x, y, z) && !(x > 3 && x < 8 && y < 4) && !(x === 10 && y > 2) && (x + y + z) % 7 !== 0;
  const size = [12, 6, 4] as const;
  const quads = greedyQuads(shape, [0, 0, 0], size);
  assert.equal(quads.reduce((sum, quad) => sum + areaOf(quad), 0), exposedFaces(shape, size));
  assert.ok(quads.length < exposedFaces(shape, size), 'faces were merged');
});

test('a shape wider than one chunk is meshed whole, with no faces on the seams', () => {
  const wide = GREEDY.chunk * 2 + 5;
  const quads = greedyQuads(box(wide, 2, 2), [0, 0, 0], [wide, 2, 2]);
  assert.equal(quads.reduce((sum, quad) => sum + areaOf(quad), 0), 2 * (wide * 2 + 2 * 2 + wide * 2));
});

test('the ruin mesh covers every exposed face of its blocks and stays small', () => {
  const ruin = ruinOn([0, 420, 0], [0, 420, 10]);
  const mesh = ruinMesh(ruin);
  const cells = ruinCells(RUIN_BLOCKS);
  const stone: Occupied = (x, y, z) => stoneInCell(RUIN_BLOCKS, x + cells.min[0], y + cells.min[1], z + cells.min[2]);
  assert.equal(mesh.vertices.length, mesh.vertexCount * RUIN_VERTEX_FLOATS);
  assert.ok(mesh.quads > 20 && mesh.quads < exposedFaces(stone, cells.size) / 8, `${mesh.quads} rectangles`);
  for (let vertex = 0; vertex < mesh.vertexCount; vertex++) {
    const radius = Math.hypot(...mesh.vertices.subarray(vertex * RUIN_VERTEX_FLOATS, vertex * RUIN_VERTEX_FLOATS + 3));
    assert.ok(radius > 420 - RUINS.buried - 0.5 && radius < 420 + 5);
  }
});
