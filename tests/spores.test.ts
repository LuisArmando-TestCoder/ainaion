/** @central Holds the spores of the caves and of the rift to what O asked of them: they are small but never too small to be found, they are the same spores in both places, and none is seen where no light reaches it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_AIR, CAVE_AIR_WGSL } from '../src/engine/gpu/shaders/cave-air.wgsl.ts';
import { RIFT_SPORES, riftSporesWgsl } from '../src/engine/gpu/shaders/rift-spores.wgsl.ts';
import { SPORE_LIGHT_WGSL, SPORE_PLACE_WGSL, SPORES } from '../src/engine/techniques/index.ts';
import { climateAt, planRoots } from '../src/engine/world/index.ts';
import { CHAMBERS } from '../src/engine/world/cave/cave-look.ts';
import { nearestPatches } from '../src/engine/world/cave/lit-patches.ts';

const SMALL = 0.02;
const SEEN_PIXELS = 1.5;
const hallway = CHAMBERS.findIndex(({ climate }) => climate === 'spores');
const shaders = { caves: CAVE_AIR_WGSL, rift: riftSporesWgsl(planRoots().rooms) };

test('spores are small in the caves and as small in the rift', () => {
  assert.ok(climateAt(hallway).size <= SMALL && RIFT_SPORES.size <= SMALL);
});

test('the caves and the rift draw the same spores, and each only as brightly as it is lit', () => {
  for (const [place, code] of Object.entries(shaders)) {
    assert.ok(code.includes(SPORE_PLACE_WGSL) && code.includes(SPORE_LIGHT_WGSL), place);
    assert.match(code, /sporeLit\(lightIn(Air|Rift)\(local/, place);
  }
  assert.ok(SPORES.litFrom[0] > 0);
});

test('no spore shrinks below what an eye can find on the screen, in either place', () => {
  assert.ok(SPORES.leastPixels >= SEEN_PIXELS);
  for (const [place, code] of Object.entries(shaders)) assert.match(code, /let size = sporeSize\(/, place);
});

test('the moss that lights the air is the moss nearest the eye, and missing moss gives no light', () => {
  const rows = Float32Array.from([[9, 0, 0, 5], [1, 0, 0, 2], [4, 0, 0, 3]].flat());
  assert.deepEqual([...nearestPatches(rows, 4, [0, 0, 0], 2)], [1, 0, 0, 2, 4, 0, 0, 3]);
  assert.deepEqual([...nearestPatches(rows.subarray(0, 4), 4, [0, 0, 0], 2)], [9, 0, 0, 5, 0, 0, 0, 0]);
  assert.ok(CAVE_AIR.moteLight.patches >= 24);
});
