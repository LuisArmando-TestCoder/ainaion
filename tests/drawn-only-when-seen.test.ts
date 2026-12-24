/** @central Proves that what the drawing leaves out could never be seen: high things the planet does not hide stay drawn, shared corners join into the same triangles, and the plain far shapes stay close to the full ones at a fraction of their size. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOLID_LAYERS } from '../src/engine/gpu/solid-pass.ts';
import { normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { coarseLoft } from '../src/engine/mesh/coarse-loft.ts';
import { gridIndices, indexed } from '../src/engine/mesh/indexed.ts';
import { rockTriangles } from '../src/engine/mesh/rock-mesh.ts';
import { meshRadius } from '../src/engine/mesh/solid-mesh.ts';
import { lathe } from '../src/engine/world/loft.ts';
import { isOverHorizon } from '../src/engine/world/over-horizon.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const EYE: Vec3 = [0, PLANET.radius + 8, 0];

test('a high thing shows overhead and hides behind the planet', () => {
  assert.ok(isOverHorizon(EYE, [0, PLANET.radius + 250, 0], 10));
  assert.ok(!isOverHorizon(EYE, [0, -PLANET.radius - 250, 0], 100));
});

test('nothing with a free line of sight is called hidden', () => {
  for (let step = 0; step < 400; step++) {
    const angle = (step / 400) * Math.PI;
    const centre = scale(normalize([Math.sin(angle), Math.cos(angle), 0]), PLANET.radius + 30 + step);
    const ray: Vec3 = [centre[0] - EYE[0], centre[1] - EYE[1], 0];
    const nearest = Array.from({ length: 200 }, (_, at) => Math.hypot(EYE[0] + (ray[0] * at) / 199, EYE[1] + (ray[1] * at) / 199)).reduce((a, b) => Math.min(a, b));
    if (nearest > PLANET.radius) assert.ok(isOverHorizon(EYE, centre, 0), `${step}`);
  }
});

test('shared corners join into the same triangles', () => {
  const loose = rockTriangles(2);
  const { vertices, indices } = indexed(loose, 3);
  assert.equal(vertices.length / 3, 162);
  assert.deepEqual(Array.from(indices).flatMap((corner) => [...vertices.subarray(corner * 3, corner * 3 + 3)]).map((value) => value.toFixed(4)), Array.from(loose).map((value) => value.toFixed(4)));
  assert.equal(new Set(gridIndices(5)).size, 36);
});

test('a straight pole keeps only its ends, and a bulge survives', () => {
  const pole = lathe([[0, 0.1], [1, 0.1], [2, 0.1], [3, 0.1]], 16);
  assert.ok(coarseLoft(pole, 0.01).rings.length < pole.rings.length);
  const bulge = lathe([[0, 0.1], [1, 0.5], [2, 0.1]], 16);
  assert.equal(coarseLoft(bulge, 0.01).rings.length, bulge.rings.length);
});

test('far shapes keep the size of the full ones and cost less', () => {
  for (const { solids } of Object.values(SOLID_LAYERS)) {
    solids.meshes.forEach((mesh, index) => {
      const far = solids.farMeshes![index]!;
      assert.ok(Math.abs(meshRadius(far) - meshRadius(mesh)) < 0.05 * meshRadius(mesh));
      assert.ok(far.indices.length < mesh.indices.length);
      assert.ok(solids.radii![index]! >= meshRadius(mesh));
    });
    const sum = (meshes: readonly { readonly indices: Uint32Array }[]): number => meshes.reduce((total, { indices }) => total + indices.length, 0);
    assert.ok(sum(solids.farMeshes!) < 0.55 * sum(solids.meshes));
  }
});
