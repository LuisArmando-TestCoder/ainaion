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
  for (const kind of FUNGI.kinds) {
    const parts = createParts();
    growShelf(parts, { at: [0, 2, 0], out: [1, 0, 0] }, kind, 0.2, 1, () => 0.5);
    const corners = cornersOf(parts.solids().corners);
    assert.equal(corners.length, kind.facets * FUNGI.profile.length);
    assert.ok(corners.every(({ matter }) => matter === MATTER.cap));
    const ring = (from: number, until: number): readonly Corner[] => corners.slice(kind.facets * from, kind.facets * until);
    assert.ok(ring(0, 5).every(({ normal }) => normal[1] > 0) && ring(7, 10).every(({ normal }) => normal[1] < 0));
    assert.ok(ring(0, 1).concat(ring(9, 10)).every(({ at }) => at[0] < 2 * FUNGI.sunk * 0.2));
    assert.ok(corners.every(({ at, normal }) => dot(sub(at, [0.05, 2.01, 0]), normal) > -0.02));
    const lip = FUNGI.profile.findIndex(([far]) => far === 1);
    assert.ok(ring(lip, lip + 1)[0]!.light > 2.5 * corners[0]!.light);
  }
});

test('the clusters keep to the trunk between their lowest and their highest', () => {
  const parts = createParts();
  const perches: number[] = [];
  growFungi(parts, (along, turn) => {
    perches.push(along);
    return { at: [Math.cos(turn), along, Math.sin(turn)], out: [Math.cos(turn), 0, Math.sin(turn)] };
  }, diceOf(5, 1));
  assert.ok(perches.length >= FUNGI.clusters * Math.min(...FUNGI.kinds.map(({ shelves }) => shelves[0])) && perches.length <= FUNGI.clusters * Math.max(...FUNGI.kinds.map(({ shelves }) => shelves[1])));
  assert.ok(Math.min(...perches) >= FUNGI.lowest && Math.max(...perches) <= FUNGI.highest + Math.max(...FUNGI.kinds.map(({ shelves, apart }) => shelves[1] * apart[1])));
});
