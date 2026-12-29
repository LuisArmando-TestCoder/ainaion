import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_GROWTH_WGSL, GROWTH_LOOK } from '../src/engine/gpu/shaders/cave-growth.wgsl.ts';
import type { Vec3 } from '../src/engine/math/index.ts';
import { blade, caveGrowths, GROWTH_FLOATS, newGrowth } from '../src/engine/mesh/index.ts';
import { CAVE_WILD, PLANT_KINDS } from '../src/engine/world/index.ts';

const cornersOf = (data: ArrayLike<number>): Vec3[] => Array.from({ length: data.length / GROWTH_FLOATS }, (_, index): Vec3 => [data[index * GROWTH_FLOATS]!, data[index * GROWTH_FLOATS + 1]!, data[index * GROWTH_FLOATS + 2]!]);

test('a leaf of a liana is narrow at both ends, widest between them, and takes four triangles', () => {
  const growth = newGrowth();
  blade(growth, [0, 0, 0], [0, 1, 0], 0.1, [1, 0, 0], [0.4, 1], 0.5);
  const corners = cornersOf(growth.data);
  assert.equal(corners.length, 12);
  const wideAt = (low: number, high: number): number => Math.max(0, ...corners.filter(([, y]) => y >= low && y <= high).map(([x]) => Math.abs(x)));
  assert.ok(wideAt(0, 0.05) < 1e-9 && wideAt(0.95, 1) < 1e-9, 'a leaf with a blunt end looks like an arrow');
  assert.ok(Math.abs(wideAt(0.3, 0.6) - 0.1) < 1e-9);
});

test('no two leaves of a strand leave the stem at one height, as the barbs of an arrow do', () => {
  const { vertices, plants } = caveGrowths();
  const kind = PLANT_KINDS.indexOf('liana');
  for (const { first, count } of plants.slice(kind * CAVE_WILD.bodies, (kind + 1) * CAVE_WILD.bodies).filter((body) => body !== undefined)) {
    const corners = cornersOf(vertices.slice(first * GROWTH_FLOATS, (first + count) * GROWTH_FLOATS));
    const stem = 22 * 3 * 6;
    const feet = Array.from({ length: 44 }, (_, leaf) => corners[stem + leaf * 12]![1]).sort((a, b) => a - b);
    feet.slice(1).forEach((foot, index) => assert.ok(foot - feet[index]! > 0.015, `two leaves stand at ${foot.toFixed(3)}`));
  }
});

test('a liana is gone before the camera touches it, and whole again before the far side of a room', () => {
  const { gone, whole } = GROWTH_LOOK.lianaVeil;
  assert.ok(gone >= 1 && whole > gone * 2 && whole < 6);
  const veil = CAVE_GROWTH_WGSL.slice(CAVE_GROWTH_WGSL.indexOf('fn growthFragment'));
  assert.match(veil, /smoothstep\([\d.]+, [\d.]+, metres\) < interleaved\(in\.clip\.xy, frame\.screen\.z % 64\.0\)\) \{\s*discard;\s*return/);
});
