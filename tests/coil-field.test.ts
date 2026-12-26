/** @central The field of the coils is a true magnetic field: nothing is gained or lost in it, it runs around no currents outside the winding, and a long winding holds an even field of its own strength. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { completeElliptic } from '../src/engine/math/elliptic.ts';
import { type AxialPlace, coilField, type Coils, fieldLine } from '../src/engine/world/coil-field.ts';

const LONG: Coils = { radius: 5, ends: [{ height: 0, winds: 1 }, { height: 400, winds: -1 }] };
const TINY = 1e-3;

test('the elliptic integral gives the known values', () => {
  assert.ok(Math.abs(completeElliptic(1, 1, 1, 1) - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(completeElliptic(Math.SQRT1_2, 1, 1, 1) - 1.8540746773) < 1e-9);
  assert.ok(Math.abs(completeElliptic(Math.SQRT1_2, 1, 1, 0.5) - 1.3506438810) < 1e-9);
});

test('inside a long winding the field is even and points along it, and outside there is almost none', () => {
  for (const out of [0, 1, 3, 4.5]) {
    const field = coilField(LONG, { out, up: 200 });
    assert.ok(Math.abs(field.up - 1) < 1e-3 && Math.abs(field.out) < 1e-3, `at ${out} m`);
  }
  assert.ok(Math.abs(coilField(LONG, { out: 12, up: 200 }).up) < 2e-3);
});

test('no field is gained or lost anywhere, and outside the winding it turns around nothing', () => {
  const at = (out: number, up: number): AxialPlace => coilField(LONG, { out, up });
  for (const [out, up] of [[2, 10], [4, 398], [9, 405], [30, 380], [60, 200], [8, -4]] as const) {
    const spread = ((out + TINY) * at(out + TINY, up).out - (out - TINY) * at(out - TINY, up).out) / (2 * TINY * out) + (at(out, up + TINY).up - at(out, up - TINY).up) / (2 * TINY);
    const curl = (at(out, up + TINY).out - at(out, up - TINY).out) / (2 * TINY) - (at(out + TINY, up).up - at(out - TINY, up).up) / (2 * TINY);
    assert.ok(Math.abs(spread) < 1e-5, `spreads by ${spread} at ${out}, ${up}`);
    assert.ok(Math.abs(curl) < 1e-5, `curls by ${curl} at ${out}, ${up}`);
  }
});

test('a field line that leaves the winding comes back to the very place it started from', () => {
  const start = { out: 3.5, up: 200 };
  let hasLeft = false;
  const line = fieldLine(LONG, start, 1, ({ out, up }, metres) => {
    hasLeft ||= out > 20;
    return (hasLeft && out < 5 && up > 200) || metres > 4000;
  });
  assert.ok(Math.abs(line.at(-1)!.out - start.out) < 0.2, `came back at ${line.at(-1)!.out}`);
});
