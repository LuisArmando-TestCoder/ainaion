import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BYTES_PER_VERTEX, meshChunk } from '../src/engine/mesh/hexel-mesher.ts';
import { partitionIntoChunks } from '../src/engine/world/chunks.ts';
import { generateColumns } from '../src/engine/world/columns.ts';
import { buildHexGrid } from '../src/engine/world/hex-planet.ts';

const grid = buildHexGrid(24);
const columns = generateColumns(grid, 7);
const chunks = partitionIntoChunks(grid, 3);

test('every triangle winds counter-clockwise around its stored normal', () => {
  for (const cells of chunks.cellsOf.slice(0, 20)) {
    const mesh = meshChunk(grid, columns, cells, () => 0);
    const view = new DataView(mesh.vertices);
    const position = (i: number): number[] => [0, 4, 8].map((offset) => view.getFloat32(i * BYTES_PER_VERTEX + offset, true));
    const normal = (i: number): number[] => [0, 1, 2].map((offset) => view.getInt8(i * BYTES_PER_VERTEX + 12 + offset) / 127);
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [mesh.indices[t]!, mesh.indices[t + 1]!, mesh.indices[t + 2]!].map(position) as [number[], number[], number[]];
      const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
      const v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
      const face = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      const n = normal(mesh.indices[t]!);
      assert.ok(face[0]! * n[0]! + face[1]! * n[1]! + face[2]! * n[2]! > 0, `triangle ${t / 3} winds against its normal`);
    }
  }
});

test('baked ambient occlusion stays within (0, 1]', () => {
  const mesh = meshChunk(grid, columns, chunks.cellsOf[0]!, () => 0);
  const view = new DataView(mesh.vertices);
  for (let i = 0; i < mesh.vertexCount; i++) {
    const ao = view.getUint8(i * BYTES_PER_VERTEX + 16) / 255;
    assert.ok(ao > 0 && ao <= 1, `vertex ${i} has ao ${ao}`);
  }
});
