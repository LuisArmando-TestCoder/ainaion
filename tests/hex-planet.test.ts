import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { cubeTexel } from '../src/engine/world/cell-cube.ts';
import { partitionIntoChunks } from '../src/engine/world/chunks.ts';
import { buildHexGrid, cellCenter, cellDegree, cellNeighbor, nearestCell } from '../src/engine/world/hex-planet.ts';

const FREQUENCY = 12;
const grid = buildHexGrid(FREQUENCY);

function distance(a: readonly number[], b: readonly number[]): number {
  return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
}

test('a geodesic of frequency F has 10F²+2 cells and exactly 12 pentagons', () => {
  assert.equal(grid.cellCount, 10 * FREQUENCY * FREQUENCY + 2);
  let pentagons = 0;
  for (let cell = 0; cell < grid.cellCount; cell++) {
    const degree = cellDegree(grid, cell);
    assert.ok(degree === 5 || degree === 6, `cell ${cell} has degree ${degree}`);
    if (degree === 5) pentagons++;
  }
  assert.equal(pentagons, 12);
});

test('every neighbour link is mutual', () => {
  for (let cell = 0; cell < grid.cellCount; cell++) {
    for (let k = 0; k < cellDegree(grid, cell); k++) {
      const other = cellNeighbor(grid, cell, k);
      const back = Array.from({ length: cellDegree(grid, other) }, (_, j) => cellNeighbor(grid, other, j));
      assert.ok(back.includes(cell), `cell ${other} does not link back to ${cell}`);
    }
  }
});

test('the greedy nearest-cell walk finds the true nearest cell', () => {
  const random = createRng(4);
  for (let i = 0; i < 300; i++) {
    const p = [random() - 0.5, random() - 0.5, random() - 0.5];
    const length = Math.hypot(...p);
    const direction = p.map((value) => value / length) as [number, number, number];
    const found = nearestCell(grid, direction, Math.floor(random() * grid.cellCount));
    let best = 0;
    for (let cell = 1; cell < grid.cellCount; cell++) {
      if (distance(cellCenter(grid, cell), direction) < distance(cellCenter(grid, best), direction)) best = cell;
    }
    assert.ok(distance(cellCenter(grid, found), direction) <= distance(cellCenter(grid, best), direction) + 1e-12);
  }
});

test('chunks partition the cells exactly once', () => {
  const chunks = partitionIntoChunks(grid, 3);
  const seen = new Uint8Array(grid.cellCount);
  chunks.cellsOf.forEach((cells, chunk) => cells.forEach((cell) => {
    seen[cell]! += 1;
    assert.equal(chunks.chunkOf[cell], chunk);
  }));
  assert.ok(seen.every((count) => count === 1));
});

test('cube texel lookup stays in range and picks the dominant axis face', () => {
  const size = 64;
  assert.equal(cubeTexel([1, 0.1, 0.2], size).face, 0);
  assert.equal(cubeTexel([-1, 0.1, 0.2], size).face, 1);
  assert.equal(cubeTexel([0.1, 1, 0.2], size).face, 2);
  assert.equal(cubeTexel([0.1, 0.2, -1], size).face, 5);
  const random = createRng(5);
  for (let i = 0; i < 1000; i++) {
    const texel = cubeTexel([random() - 0.5, random() - 0.5, random() - 0.5], size);
    assert.ok(texel.x >= 0 && texel.x < size && texel.y >= 0 && texel.y < size);
  }
});
