import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GORGE, midnightIn, planRoots, plainAt, surfaceLight } from '../src/engine/world/index.ts';
import { sunThroughAir } from '../src/engine/world/sky-light.ts';

test('the sky opens over the plateau and is shut deep in the rift', () => {
  assert.equal(surfaceLight([226, plainAt(226, 61) + 2, 61]).open, 1);
  assert.equal(surfaceLight([0, 0, 40]).open, 0);
});

test('the jungle is treated as a meadow and the salt as water and snow', () => {
  assert.equal(surfaceLight([226, plainAt(226, 61) + 2, 61]).lands.meadow, 1);
  const { meadow, water, snow } = surfaceLight([400, plainAt(400, 500) + 2, 500]).lands;
  assert.ok(meadow < 0.01 && Math.abs(water + snow - 1) < 0.01);
});

test('midnight stays out of the lit rooms', () => {
  for (const { heart } of planRoots().hollows) assert.equal(surfaceLight(heart).outdoors, 0);
  assert.equal(surfaceLight([0, GORGE.rim + 40, 0]).outdoors, 1);
  assert.equal(midnightIn(surfaceLight([0, 200, 0]).lands, 0, [0, 1, 0]).strength, 0);
});

test('a low sun is redder and dimmer than a high one, and a sunken sun gives nothing', () => {
  const [high, low] = [sunThroughAir(0.9), sunThroughAir(0.06)];
  assert.ok(low[0] < high[0] && low[0] / low[2] > high[0] / high[2]);
  assert.deepEqual(sunThroughAir(-0.3), [0, 0, 0]);
});
