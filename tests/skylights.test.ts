/** @central Every hole that lets the day into the deep caves is lit by one light and from its top down: no lid cuts a shaft off, and no cave brings a light of its own for a hole. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAR_CAVE_WGSL } from '../src/engine/gpu/shaders/far-cave.wgsl.ts';
import { GREAT_CAVE_WGSL } from '../src/engine/gpu/shaders/great-cave.wgsl.ts';
import { SKYLIGHT_LOOK } from '../src/engine/gpu/shaders/skylight.wgsl.ts';
import { FAR_ZONE, farShareAt } from '../src/engine/world/roots/far-zone.ts';
import { SKYLIGHTS } from '../src/engine/world/roots/skylights.ts';

const SHAFTS = SKYLIGHTS.filter(({ foot, top }) => top > foot);
const [OPENS] = FAR_ZONE.west.opens;

test('a shaft belongs to the caves from its foot up to where the open sky takes over', () => {
  assert.ok(SHAFTS.length > 0);
  for (const { at: [x, z], foot } of SHAFTS) for (let y = foot; y <= OPENS; y += 1) assert.equal(farShareAt([x, y, z]), 1, `cut off at ${y}`);
});

test('a shaft is brighter the nearer it is to the sky', () => {
  assert.ok(SKYLIGHT_LOOK.shaft.atFoot < 1);
});

test('every hole is lit by the one light of all skylights', () => {
  const lit = `${GREAT_CAVE_WGSL}${FAR_CAVE_WGSL}`;
  SKYLIGHTS.forEach((_, which) => assert.ok(lit.includes(`skylit(SKYLIGHTS[${which}], local`), `hole ${which}`));
});
