/** @central Garden lamp posts and pond lanterns keep the proportions and the light schedule that make them read as lamps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GARDEN_FURNITURE, GARDEN_OBJECT_KINDS, GARDEN_OBJECT_FLOATS, GARDEN_OBJECT_LAYER, GARDEN_OBJECT_PARTS, GARDEN_OBJECT_VERTICES, GARDEN_OBJECTS, type GardenObjectPart } from '../src/engine/world/garden-objects.ts';
import { GARDENS } from '../src/engine/world/garden.ts';

const top = (part: { half: readonly number[]; middle: readonly number[] }): number => part.middle[1] + part.half[1];
const bottom = (part: { half: readonly number[]; middle: readonly number[] }): number => part.middle[1] - part.half[1];

test('a lamp post is a thin pole under a wider lamp under a wider cap', () => {
  const [pole, lamp, cap] = GARDEN_FURNITURE['lamp post'] as readonly GardenObjectPart[] & { 0: GardenObjectPart; 1: GardenObjectPart; 2: GardenObjectPart };
  assert.ok(pole.half[0] < lamp.half[0] && lamp.half[0] < cap.half[0]);
  assert.ok(Math.abs(top(pole) - bottom(lamp)) < 1e-9 && Math.abs(top(lamp) - bottom(cap)) < 1e-9, 'the parts stack without gaps');
  assert.ok(bottom(lamp) > 1.8, 'the lamp hangs above the being');
  assert.ok(lamp.glows && !pole.glows && !cap.glows);
});

test('every kind has the same number of boxes, and nothing but lamps and lanterns glows', () => {
  for (const kind of GARDEN_OBJECT_KINDS) {
    const parts = GARDEN_FURNITURE[kind];
    assert.equal(parts.length, GARDEN_OBJECT_PARTS);
    for (const part of parts) {
      assert.ok(bottom(part) >= -1e-9, `${kind} stands on the ground`);
      assert.ok(!part.glows || kind === 'lamp post' || kind === 'pond lantern');
    }
  }
});

test('the being walks under an arch and through its posts, a fence joins the next, a bench seats at knee height', () => {
  const [left, right, flowers] = GARDEN_FURNITURE['flower arch'] as readonly GardenObjectPart[] & { 0: GardenObjectPart; 1: GardenObjectPart; 2: GardenObjectPart };
  assert.ok(right.middle[2] - right.half[2] - (left.middle[2] + left.half[2]) >= 2 * GARDENS.gateHalfWidth, 'posts clear the gate');
  assert.ok(bottom(flowers) > 2.2);
  assert.ok(2 * GARDEN_FURNITURE.fence[2]!.half[2] >= GARDEN_OBJECT_LAYER.spacing, 'a rail reaches the next cell');
  const seat = top(GARDEN_FURNITURE.bench[0]!);
  assert.ok(seat > 0.35 && seat < 0.6);
});

test('lamps light up as the sun sinks, and are fully lit before it is dark', () => {
  assert.ok(GARDEN_OBJECTS.fullGlowBelowSun < GARDEN_OBJECTS.glowsBelowSun);
  assert.ok(GARDEN_OBJECTS.glow[0] > GARDEN_OBJECTS.glow[1] && GARDEN_OBJECTS.glow[1] > GARDEN_OBJECTS.glow[2], 'the light is warm');
});

test('the lattice is fine enough to find the cells beside a path', () => {
  assert.ok(GARDEN_OBJECT_LAYER.spacing <= GARDENS.latticeMetres);
  assert.ok(GARDEN_OBJECTS.besidePathMetres <= GARDENS.latticeMetres);
});

test('every box of an object has its thirty six vertices and the instance fits three vec4s', () => {
  assert.equal(GARDEN_OBJECT_VERTICES, GARDEN_OBJECT_PARTS * 36);
  assert.equal(GARDEN_OBJECT_FLOATS, 12);
});
