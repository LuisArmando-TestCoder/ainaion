/** @central Holds the spores of the caves and of the rift to what O asked of them: they are 30% smaller than the first ones, they keep their depth, the far ones are strewn thinly, they are the same spores in both places, and in the rift they show by day only inside the rays of light and at midnight everywhere. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_AIR_WGSL } from '../src/engine/gpu/shaders/cave-air.wgsl.ts';
import { MIDNIGHT_SPORE, RIFT_SPORES, riftSporesWgsl } from '../src/engine/gpu/shaders/rift-spores.wgsl.ts';
import { SPORE_LOOK_WGSL, SPORE_PLACE_WGSL, SPORES } from '../src/engine/techniques/index.ts';
import { climateAt, planRoots } from '../src/engine/world/index.ts';
import { CHAMBERS } from '../src/engine/world/cave/cave-look.ts';

const FIRST_SIZE = 0.036;
const COARSEST_LINES = 500;
const hallway = CHAMBERS.findIndex(({ climate }) => climate === 'spores');
const shaders = { caves: CAVE_AIR_WGSL, rift: riftSporesWgsl(planRoots().rooms) };

test('spores are 30% smaller than the first ones of the caves, and as large in the rift', () => {
  for (const size of [climateAt(hallway).size, RIFT_SPORES.size]) assert.ok(Math.abs(size / FIRST_SIZE - 0.7) < 0.01);
});

test('the caves and the rift draw the same spores', () => {
  for (const [place, code] of Object.entries(shaders)) assert.ok(code.includes(SPORE_PLACE_WGSL) && code.includes(SPORE_LOOK_WGSL), place);
});

test('by day a spore of the rift shows only inside a ray, and at midnight every one shows in the blue of midnight', () => {
  const from = shaders.rift.indexOf('fn lightInRift(');
  const body = shaders.rift.slice(from, shaders.rift.indexOf('\n}', from));
  assert.ok(RIFT_SPORES.inRay[0] > 0.2 && RIFT_SPORES.inShaft[0] > 0);
  assert.match(body, /roots\.sunlight\.rgb \* smoothstep\([^)]*sunAt\(local\)\)/);
  assert.match(body, /return sun \+ cave \+ vec3f\([^)]*\) \* roots\.sunWay\.w;/);
  assert.ok(MIDNIGHT_SPORE[2]! > 1.5 * MIDNIGHT_SPORE[0]!, 'the midnight spores are not blue');
  assert.doesNotMatch(body, /lampOn/);
});

test('a spore grows smaller with distance all the way to where it fades, so near ones look near', () => {
  const smallest = 0.6 * RIFT_SPORES.size;
  for (const wide of [1, SPORES.wide]) {
    const stopsShrinking = (smallest * Math.sqrt(wide) * COARSEST_LINES) / SPORES.leastPixels;
    assert.ok(stopsShrinking > SPORES.box[0] * 0.5 * wide * 0.7, `a spore of the box ${wide} stops at ${stopsShrinking} m`);
  }
  for (const [place, code] of Object.entries(shaders)) assert.match(code, /let size = sporeSize\(/, place);
});

test('far spores are strewn more thinly than near ones, so they never fill the picture', () => {
  const room = SPORES.box.reduce((product, side) => product * side, 1);
  const strewn = (RIFT_SPORES.grains - SPORES.close) / (room * SPORES.wide ** 3);
  assert.ok(strewn < (SPORES.close / room) * 0.4);
  for (const [place, code] of Object.entries(shaders)) assert.match(code, /sporeFades\(start, away, wide\)/, place);
});
