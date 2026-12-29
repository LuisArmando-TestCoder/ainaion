/** @central The airship, held to what it promises: whoever comes up the ramp can walk through every storey to the great window in the nose, every outlook stands on a floor with room over the head, nothing in its meshes is without a number, and its shade falls on the land beneath it and nowhere else. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { meshOf } from '../src/engine/mesh/airship/airship-pieces-mesh.ts';
import { AIRSHIP, airshipIn, airshipSpans, standsOf } from '../src/engine/world/airship/index.ts';

const RADIUS = 4767;
const SEED = 7;
const STEP_UP = 0.55;
const HEAD = 1.9;
const moorings = airshipIn({ radius: RADIUS, heightAt: () => 100, seenFrom: [0, 1, 0], looksAt: [0, 0, 1] });

const WAY: readonly (readonly [number, number])[] = [[-400, 0], [450, 0], [455, 14], [312, 14], [312, 52], [-20, 52], [-20, 78], [96, 78], [120, 78], [120, 60], [180, 56], [212, 56], [212, 78], [336, 78], [350, 78], [350, 72], [350, 52], [340, 52], [340, 30], [560, 30], [590, 0], [950, 0]];

test('one can walk from the ramp to the nose', () => {
  const spansAt = airshipSpans(AIRSHIP);
  let height = AIRSHIP.halls.arcade.floor - 208 * AIRSHIP.ramp.falls;
  WAY.slice(1).forEach(([x1, z1], leg) => {
    const [x0, z0] = WAY[leg]!;
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
    for (let step = 1; step <= steps; step++) {
      const [x, z] = [x0 + ((x1 - x0) * step) / steps, z0 + ((z1 - z0) * step) / steps];
      const spans = spansAt(x, z);
      const top = spans.findLast(({ low }) => low < height + 0.3)?.top ?? -Infinity;
      const roof = spans.find(({ low }) => low > top + 0.01)?.low ?? Infinity;
      assert.ok(Math.abs(top - height) < STEP_UP && roof - top > HEAD, `at ${x.toFixed(1)}, ${z.toFixed(1)}: from ${height.toFixed(2)} to ${top.toFixed(2)} under ${roof.toFixed(2)}`);
      height = top;
    }
  });
  assert.ok(Math.abs(height - AIRSHIP.halls.terrace.floor) < STEP_UP);
});

test('every outlook aboard stands on a floor', () => {
  const ground = moorings.groundOf(SEED);
  for (const { up, above } of moorings.outlooksOf(SEED).filter(({ isAloft }) => isAloft)) {
    const feet = RADIUS + above!;
    const over = feet - ground.topUnder(up, feet, 0.3);
    assert.ok(over >= 0 && over < 2 && !ground.holds(scale(up, feet)) && ground.roofOver(scale(up, feet), 0.3) - feet > HEAD);
  }
});

test('no corner of its pieces is without a number', () => {
  for (const { name, pieces } of standsOf(AIRSHIP)) {
    const { solid, veiled } = meshOf(pieces);
    assert.ok([solid.whole, solid.detail, solid.fine, veiled].every((mesh) => mesh.every(Number.isFinite)), name);
  }
});

test('its shade falls on the land beneath it and nowhere else', () => {
  const ship = moorings.airshipOf(SEED);
  const land = (up: Vec3): Vec3 => scale(normalize(up), RADIUS);
  assert.ok(moorings.sunPast(land(ship.up), ship.up, SEED) < 0.1);
  assert.equal(moorings.sunPast(land(ship.ahead), ship.up, SEED), 1);
  assert.ok(length(land(ship.up)) < ship.radius);
});
