/** @central Garden lamp posts and pond lanterns keep the proportions and the light schedule that make them read as lamps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GARDEN_OBJECT_FLOATS, GARDEN_OBJECT_LAYER, GARDEN_OBJECT_PARTS, GARDEN_OBJECT_VERTICES, GARDEN_OBJECTS } from '../src/engine/world/garden-objects.ts';
import { GARDENS } from '../src/engine/world/garden.ts';

test('a lamp post is a thin pole under a wider lamp under a wider cap', () => {
  assert.ok(GARDEN_OBJECTS.poleHalfWidth < GARDEN_OBJECTS.lampHalfWidth);
  assert.ok(GARDEN_OBJECTS.lampHalfWidth < GARDEN_OBJECTS.capHalfWidth);
  assert.ok(GARDEN_OBJECTS.poleHeight > 1.8, 'the lamp hangs above the being');
});

test('lamps light up as the sun sinks, and are fully lit before it is dark', () => {
  assert.ok(GARDEN_OBJECTS.fullGlowBelowSun < GARDEN_OBJECTS.glowsBelowSun);
  assert.ok(GARDEN_OBJECTS.glow[0] > GARDEN_OBJECTS.glow[1] && GARDEN_OBJECTS.glow[1] > GARDEN_OBJECTS.glow[2], 'the light is warm');
});

test('the lattice is fine enough to find the cells beside a path', () => {
  assert.ok(GARDEN_OBJECT_LAYER.spacing <= GARDENS.latticeMetres);
  assert.ok(GARDEN_OBJECTS.lampBesidePathMetres <= GARDENS.latticeMetres);
});

test('every box of an object has its thirty six vertices and the instance fits three vec4s', () => {
  assert.equal(GARDEN_OBJECT_VERTICES, GARDEN_OBJECT_PARTS * 36);
  assert.equal(GARDEN_OBJECT_FLOATS, 12);
});
