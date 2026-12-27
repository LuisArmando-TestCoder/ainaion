import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOATING_VERTEX_BYTES, growFloating } from '../src/engine/mesh/roots/floating-bodies.ts';
import { FLOATING_KINDS, FLOATING_ROW_FLOATS, plainAt, setAfloat } from '../src/engine/world/index.ts';

const { rows, runs } = setAfloat();
const placeOf = (row: Float32Array, seconds: number): readonly [number, number, number] => {
  const turn = row[3]! + row[7]! * seconds;
  return [
    row[0]! + row[4]! * (Math.cos(turn) + 0.24 * Math.cos(2 * turn + row[3]!)),
    row[1]! + row[5]! * (Math.sin(2 * turn + row[3]! * 3) + 0.3 * Math.sin(5 * turn)),
    row[2]! + row[6]! * (Math.sin(turn) + 0.24 * Math.sin(2 * turn + row[3]! * 1.7)),
  ];
};

test('every kind has a sound body and is set afloat', () => {
  for (const kind of FLOATING_KINDS) {
    const { vertices, triangles } = growFloating(kind);
    const corners = vertices.byteLength / FLOATING_VERTEX_BYTES;
    assert.ok(triangles.length > 0 && triangles.length / 3 < 2500, kind);
    assert.ok(triangles.every((corner) => corner < corners), kind);
    assert.ok(runs.some((run) => run.kind === kind), kind);
  }
});

test('the rows are all told and hold only numbers', () => {
  assert.equal(runs.reduce((sum, { count }) => sum + count, 0) * FLOATING_ROW_FLOATS, rows.length);
  assert.ok(rows.every(Number.isFinite));
});

test('what floats stays within the ball it is looked for in, and above the land', () => {
  for (const { kind, first, count, centre, radius } of runs) for (let at = first; at < first + count; at++) {
    const row = rows.subarray(at * FLOATING_ROW_FLOATS, (at + 1) * FLOATING_ROW_FLOATS);
    for (let step = 0; step < 48; step++) {
      const [x, y, z] = placeOf(row, (step / 48) * ((2 * Math.PI) / Math.abs(row[7]!)));
      assert.ok(Math.hypot(x - centre[0], y - centre[1], z - centre[2]) <= radius, `${kind} leaves its ball`);
      assert.ok(y > plainAt(x, z) + 0.5, `${kind} at ${x.toFixed()} ${y.toFixed()} ${z.toFixed()} meets the land at ${plainAt(x, z).toFixed()}`);
    }
  }
});
