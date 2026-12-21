import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footprintStrength } from '../src/engine/physics/footprints.ts';
import { footprintOffset, trailOffset } from '../src/engine/world/footprint.ts';
import { TRAIL } from '../src/engine/world/terrain-params.ts';

test('a footprint stamp conserves sand: the rim holds what the print removes', () => {
  const step = 0.002;
  let net = 0;
  let dug = 0;
  for (let along = -1; along <= 1; along += step) {
    for (let across = -0.6; across <= 0.6; across += step) {
      const offset = footprintOffset(along, across, 1) * step * step;
      net += offset;
      dug += Math.min(offset, 0);
    }
  }
  assert.ok(dug < 0);
  assert.ok(Math.abs(net) < Math.abs(dug) * 0.01, `net volume ${net} vs dug ${dug}`);
});

test('wind fills footprints back in over time', () => {
  assert.equal(footprintStrength(0), 1);
  assert.ok(footprintStrength(60) < 1 && footprintStrength(60) > footprintStrength(600));
  assert.ok(footprintStrength(1200) < 0.001);
});

test('the trail furrow conserves sand and fades with the prints it joins', () => {
  const step = 0.0005;
  let net = 0;
  let dug = 0;
  for (let across = -0.8; across <= 0.8; across += step) {
    const offset = trailOffset(across, 1) * step;
    net += offset;
    dug += Math.min(offset, 0);
  }
  assert.ok(dug < 0);
  assert.ok(Math.abs(net) < Math.abs(dug) * 0.01, `net ${net} vs dug ${dug}`);
  assert.equal(trailOffset(0, 1), -TRAIL.depth);
  assert.ok(Math.abs(trailOffset(0, footprintStrength(300))) < Math.abs(trailOffset(0, 1)) * 0.1);
});
