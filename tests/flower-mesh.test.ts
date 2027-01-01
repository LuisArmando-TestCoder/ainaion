import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOWER_MESHES } from '../src/engine/gpu/flower-pass.ts';
import { FLOWER_LEAVES, FLOWER_PART, FLOWER_VERTEX_FLOATS } from '../src/engine/mesh/flower-mesh.ts';
import type { SolidMesh } from '../src/engine/mesh/solid-mesh.ts';
import { MAX_LAYERS, MAX_PETALS } from '../src/engine/world/flora.ts';

const [far, near] = FLOWER_MESHES;
const cornersOf = ({ vertices }: SolidMesh): readonly Float32Array[] => Array.from({ length: vertices.length / FLOWER_VERTEX_FLOATS }, (_, index) => vertices.subarray(index * FLOWER_VERTEX_FLOATS, (index + 1) * FLOWER_VERTEX_FLOATS));
const partsOf = (mesh: SolidMesh): Set<number> => new Set(cornersOf(mesh).map(([part]) => part!));
const trianglesOf = ({ indices }: SolidMesh): readonly number[][] => Array.from({ length: indices.length / 3 }, (_, index) => [...indices.subarray(index * 3, index * 3 + 3)]);

test('the far flower has one layer of petals; the near one has every layer and a heart', () => {
  assert.equal(partsOf(far).size, 1 + MAX_PETALS);
  assert.equal(partsOf(near).size, 2 + FLOWER_LEAVES + MAX_PETALS * MAX_LAYERS);
  assert.ok(partsOf(near).has(FLOWER_PART.heart) && !partsOf(far).has(FLOWER_PART.heart));
});

test('every triangle stays within one part, uses three corners that exist, and turns the same way', () => {
  for (const mesh of FLOWER_MESHES) {
    const corners = cornersOf(mesh);
    for (const triangle of trianglesOf(mesh)) {
      const [a, b, c] = triangle.map((index) => corners[index]!) as [Float32Array, Float32Array, Float32Array];
      assert.equal(new Set([a[0], b[0], c[0]]).size, 1);
      const turn = (b[2]! - a[2]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[2]! - a[2]!);
      assert.ok(turn < 0, `part ${a[0]} turns by ${turn}`);
    }
  }
});

test('a far flower stays as light as it was, and a near one is light enough for hundreds', () => {
  assert.ok(trianglesOf(far).length <= 26);
  assert.ok(trianglesOf(near).length <= 640, `${trianglesOf(near).length} triangles`);
});
