/** @central Bracket fungi: every shelf is a closed little dome that faces outward, stands on the bark that holds it, and is dark at its root and pale at its lip. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { FUNGI, growFungi, growShelf } from '../src/engine/mesh/woodland/fungi.ts';
import { createParts, MATTER, SOLID_FLOATS } from '../src/engine/mesh/woodland/parts.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';

type Corner = { readonly at: Vec3; readonly matter: number; readonly normal: Vec3; readonly light: number };

const cornersOf = (data: Float32Array): readonly Corner[] => Array.from({ length: data.length / SOLID_FLOATS }, (_, index) => {
  const row = [...data.subarray(index * SOLID_FLOATS, (index + 1) * SOLID_FLOATS)];
  return { at: row.slice(0, 3) as unknown as Vec3, matter: row[3]!, normal: row.slice(4, 7) as unknown as Vec3, light: row[8]! + row[9]! + row[10]! };
});

test('a shelf is smooth, faces outward and is palest at its lip', () => {
  const parts = createParts();
  growShelf(parts, { at: [0, 2, 0], out: [1, 0, 0] }, 0.2, 1);
  const corners = cornersOf(parts.solids().corners);
  assert.equal(corners.length, FUNGI.facets * FUNGI.profile.length);
  assert.ok(corners.every(({ matter }) => matter === MATTER.cap));
  const top = corners.slice(0, FUNGI.facets * 2);
  const under = corners.slice(-FUNGI.facets);
  assert.ok(top.every(({ normal }) => normal[1] > 0.5) && under.every(({ normal }) => normal[1] < 0));
  assert.ok(corners.every(({ at, normal }) => dot(sub(at, [0.05, 2.01, 0]), normal) > -0.02));
  const lip = FUNGI.facets * 3;
  assert.ok(corners[lip]!.light > 4 * corners[0]!.light);
});

test('the clusters keep to the trunk between their lowest and their highest', () => {
  const parts = createParts();
  const perches: number[] = [];
  growFungi(parts, (along, turn) => {
    perches.push(along);
    return { at: [Math.cos(turn), along, Math.sin(turn)], out: [Math.cos(turn), 0, Math.sin(turn)] };
  }, diceOf(5, 1));
  assert.ok(perches.length >= FUNGI.clusters * FUNGI.shelves[0] && perches.length <= FUNGI.clusters * FUNGI.shelves[1]);
  assert.ok(Math.min(...perches) >= FUNGI.lowest && Math.max(...perches) <= FUNGI.highest + FUNGI.shelves[1] * FUNGI.apart[1]);
});
