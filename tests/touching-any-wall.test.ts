/** @central Hands on every shape of wall. Low, stepped, leaning, round, broken and thin walls: whatever stops him, a hand lies at it, whatever runs beside him, the near hand strokes it, or steps along it where it is steep ground, and no arm trembles. Add every new shape of wall to SHAPES or BESIDE. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EAST, type Local, ORIGIN, shapedTerrain } from './support/terrains.ts';
import { assertFendsOff, assertNoArmTrembles, assertStepsAlong, assertStrokes, walked } from './support/wall-walks.ts';

const WALK_TICKS = 420;

type Shape = (at: Local) => number;

const SHAPES: Readonly<Record<string, Shape>> = {
  'a wall as high as his chest': ({ east }) => (east > 3 ? 1.4 : 0),
  'a wall as high as his ribs': ({ east }) => (east > 3 ? 1.2 : 0),
  'a wall as high as his belly': ({ east }) => (east > 3 ? 1.12 : 0),
  'a pillar': ({ east, north }) => (Math.hypot(east - 4, north) < 0.6 ? 6 : 0),
  'a thin pillar': ({ east, north }) => (Math.hypot(east - 4, north) < 0.25 ? 6 : 0),
  'a trunk a little aside': ({ east, north }) => (Math.hypot(east - 4, north - 0.1) < 0.35 ? 8 : 0),
  'an inner corner': ({ east, north }) => (east + Math.abs(north) * 0.8 > 4 ? 6 : 0),
  'an outer edge': ({ east, north }) => (east - Math.abs(north) * 0.8 > 4 ? 6 : 0),
  'a face that leans back': ({ east }) => Math.max(0, (east - 3) * 2.75),
  'a round tower': ({ east, north }) => (Math.hypot(east - 6, north - 0.6) < 3 ? 6 : 0),
  'a fence of one board': ({ east }) => (east > 3 && east < 3.12 ? 1.5 : 0),
  'rough masonry': ({ east, north }) => (east > 3 + (Math.floor(north * 2.5) % 2 ? 0.04 : 0) ? 4 : 0),
};

const BESIDE: Readonly<Record<string, Shape>> = {
  'a chest-high wall': ({ north }) => (north > 0.45 ? 1.2 : 0),
  'a stepped wall': ({ north }) => (north > 0.6 ? 4 : north > 0.45 ? 1 : 0),
  'a leaning wall': ({ north }) => Math.max(0, (north - 0.1) * 2.75),
  masonry: ({ east, north }) => (north > 0.45 + (Math.floor(east * 2.5) % 2 ? 0.04 : 0) ? 4 : 0),
};

for (const [name, shape] of Object.entries(SHAPES)) {
  test(`into ${name}: a hand lies at it and no arm trembles`, () => {
    const walk = walked(shapedTerrain(shape), ORIGIN, EAST, WALK_TICKS);
    assert.ok(walk.simulation.walker().blocked);
    assertFendsOff(walk);
  });
}

for (const [name, shape] of Object.entries(BESIDE)) {
  test(`along ${name}: the near hand strokes it and no arm trembles`, () => {
    const walk = walked(shapedTerrain(shape), ORIGIN, EAST, WALK_TICKS);
    assertNoArmTrembles(walk);
    assertStrokes(walk);
  });
}

test('along a slope of sixty degrees: the near hand steps from hold to hold and lands on each, and no arm trembles', () => {
  const walk = walked(shapedTerrain(({ north }) => Math.max(0, north * 1.73)), ORIGIN, EAST, WALK_TICKS);
  assertNoArmTrembles(walk);
  assertStepsAlong(walk);
});
