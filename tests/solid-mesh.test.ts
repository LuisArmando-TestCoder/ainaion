/** @central The meshes of every set of solids are sound and light enough to draw by the hundred. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAINT_FLOATS, SOLID_VERTEX_FLOATS, solidMeshes, solidPaints } from '../src/engine/mesh/solid-mesh.ts';
import { GARDEN_FURNITURE } from '../src/engine/world/garden-objects.ts';
import { SAND_SOLIDS } from '../src/engine/world/sand-landmarks.ts';
import { SNOW_WILD_SOLIDS } from '../src/engine/world/snow-flora.ts';
import type { SolidSet } from '../src/engine/world/solid-set.ts';

const SETS: Readonly<Record<string, SolidSet>> = { garden: GARDEN_FURNITURE, snow: SNOW_WILD_SOLIDS, sand: SAND_SOLIDS };
const MOST_TRIANGLES = 6000;

for (const [name, set] of Object.entries(SETS)) {
  test(`${name} meshes are finite with unit normals, and every index, paint and rise is in range`, () => {
    const paints = solidPaints(set).length / PAINT_FLOATS;
    assert.equal(paints, Object.values(set).reduce((sum, kind) => sum + kind.parts.length, 0));
    solidMeshes(set).forEach(({ vertices, indices }, kind) => {
      const label = Object.keys(set)[kind]!;
      const count = vertices.length / SOLID_VERTEX_FLOATS;
      assert.ok(indices.every((index) => index < count));
      assert.ok(vertices.every(Number.isFinite), `${label} has a broken vertex`);
      for (let vertex = 0; vertex < count; vertex++) {
        const [, , , paint, x, y, z, rise] = Array.from(vertices.subarray(vertex * SOLID_VERTEX_FLOATS, (vertex + 1) * SOLID_VERTEX_FLOATS)) as [number, number, number, number, number, number, number, number];
        assert.ok(paint < paints);
        assert.ok(rise >= 0 && rise <= 1);
        assert.ok(Math.abs(Math.sqrt(x * x + y * y + z * z) - 1) < 1e-4, `${label} vertex ${vertex}`);
      }
      assert.ok(indices.length / 3 < MOST_TRIANGLES, `${label} has ${indices.length / 3} triangles`);
    });
  });
}
