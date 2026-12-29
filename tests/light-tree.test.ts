import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trunkOf, surfaceRootsOf } from '../src/engine/mesh/roots/tree-trunk.ts';
import { lakeBedAt } from '../src/engine/mesh/roots/far-garden.ts';
import { lightTreePlan } from '../src/engine/world/roots/light-tree.ts';

const DEEPEST_OF_THE_TRUNK = -4;
const GAP = 0.12;

test('every root of the tree of light lies on the ground from the trunk to its tip, and ends in it', () => {
  const roots = surfaceRootsOf(lightTreePlan, 2, lakeBedAt);
  assert.ok(roots.length > 10);
  for (const { points, girths } of roots) {
    const gaps = points.map(([x, y, z], step) => y - girths[step]! - lakeBedAt(x, z));
    assert.ok(Math.max(...gaps) < GAP, `a root hangs ${Math.max(...gaps).toFixed(2)} m over the ground`);
    const [x, y, z] = points.at(-1)!;
    assert.ok(y < lakeBedAt(x, z), 'its tip is buried');
  }
});

test('the trunk of the tree of light goes down into the islet on every side', () => {
  const { columnAt } = trunkOf(lightTreePlan);
  lightTreePlan.buttresses.forEach((_, index) => {
    const [x, , z] = columnAt(index, { out: 1, aside: 0, even: 0.5 }, 0);
    assert.ok(lakeBedAt(x, z) > DEEPEST_OF_THE_TRUNK, `a buttress ends ${lakeBedAt(x, z).toFixed(1)} m under its foot`);
  });
});
