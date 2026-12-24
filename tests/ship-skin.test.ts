/** @central The skin on the ships: a look for every paint, and pictures that repeat without a seam. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MACHINERY, PLATES, SHIP_SKIN, SKIN_PICTURE, WEAR } from '../src/engine/gpu/shaders/ship-skin.wgsl.ts';
import { SHIP_PAINTS } from '../src/engine/world/ship.ts';

test('every paint has a skin of its own, in the order the prisms count their paints', () => {
  assert.deepEqual(Object.keys(SHIP_SKIN), Object.keys(SHIP_PAINTS));
});

test('the pictures can be halved down to one texel', () => {
  assert.ok(Number.isInteger(Math.log2(SKIN_PICTURE.texels)));
  assert.equal(SKIN_PICTURE.texels % SKIN_PICTURE.workgroup, 0);
});

test('a gap between two plates is wide enough for its picture to hold', () => {
  for (const { tileMetres, gap } of [PLATES, MACHINERY]) tileMetres.forEach((metres) => assert.ok(gap * 2 > metres / SKIN_PICTURE.texels));
});

test('what glows wears no plates', () => {
  for (const [paint, { glow }] of Object.entries(SHIP_PAINTS)) if (glow > 0) assert.equal(SHIP_SKIN[paint as keyof typeof SHIP_PAINTS].wears, 'nothing');
});

test('the grain of the wear is coarse enough for its picture', () => {
  WEAR.grains.forEach((cells) => assert.ok(SKIN_PICTURE.texels / cells > 4));
});
