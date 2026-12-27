import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLodIndices } from '../src/engine/mesh/chunk-indices.ts';
import { CHUNK_COUNT, chunkCenter, FACES, faceDirection, GRID_SIDE, gridDirection, unwarp, warp } from '../src/engine/world/cube-sphere.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const SKIRT_OFFSET = GRID_SIDE * GRID_SIDE;
const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

test('every face basis is orthonormal', () => {
  for (const { normal, right, down } of FACES) {
    assert.equal(dot(normal, right), 0);
    assert.equal(dot(normal, down), 0);
    assert.equal(dot(right, down), 0);
  }
});

test('warp and unwarp are inverses', () => {
  const random = createRng(6);
  for (let i = 0; i < 200; i++) {
    const s = random() * 2 - 1;
    assert.ok(Math.abs(unwarp(warp(s)) - s) < 1e-12);
  }
});

test('neighbouring chunks share their edge vertices across every seam', () => {
  const directions = new Map<string, number>();
  const key = (d: readonly number[]): string => d.map((x) => x.toFixed(6)).join(',');
  for (let chunk = 0; chunk < CHUNK_COUNT; chunk++) {
    for (let k = 0; k < GRID_SIDE; k++) {
      for (const [i, j] of [[k, 0], [k, GRID_SIDE - 1], [0, k], [GRID_SIDE - 1, k]] as const) {
        const id = key(gridDirection(chunk, i, j));
        directions.set(id, (directions.get(id) ?? 0) + 1);
      }
    }
  }
  for (const [id, count] of directions) assert.ok(count >= 2, `edge vertex ${id} belongs to one chunk only`);
});

test('the chunks cover the sphere: every direction lies near some chunk centre', () => {
  const centers = Array.from({ length: CHUNK_COUNT }, (_, c) => chunkCenter(c));
  const random = createRng(8);
  for (let i = 0; i < 500; i++) {
    const d = faceDirection(Math.floor(random() * 6), random() * 2 - 1, random() * 2 - 1);
    const nearest = Math.max(...centers.map((c) => dot(c, d)));
    assert.ok(nearest > Math.cos(0.2), 'direction far from every chunk');
  }
});

test('surface triangles of every lod face outward and skirts only touch edges', () => {
  for (const { stride, indices } of buildLodIndices(PLANET.chunkQuads)) {
    for (let t = 0; t < indices.length; t += 3) {
      const ids = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
      if (ids.some((id) => id >= SKIRT_OFFSET)) {
        for (const id of ids.map((v) => v % SKIRT_OFFSET)) {
          const i = id % GRID_SIDE;
          const j = Math.floor(id / GRID_SIDE);
          assert.ok(i === 0 || j === 0 || i === GRID_SIDE - 1 || j === GRID_SIDE - 1, 'skirt vertex off the edge');
        }
        continue;
      }
      const [a, b, c] = ids.map((id) => gridDirection(0, id % GRID_SIDE, Math.floor(id / GRID_SIDE)));
      const e1 = [b![0] - a![0], b![1] - a![1], b![2] - a![2]];
      const e2 = [c![0] - a![0], c![1] - a![1], c![2] - a![2]];
      const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
      assert.ok(dot(n, a!) > 0, `stride ${stride}: triangle faces inward`);
    }
  }
});
