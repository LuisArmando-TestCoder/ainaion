import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footprintStrength } from '../src/engine/physics/footprints.ts';
import { footprintOffset } from '../src/engine/world/footprint.ts';

function integrate(angle: number): { net: number; dug: number } {
  const print = { x: 0.3, z: -0.2, angle, strength: 1 };
  const step = 0.004;
  let net = 0;
  let dug = 0;
  for (let x = -1; x <= 1.6; x += step) {
    for (let z = -1.5; z <= 1.1; z += step) {
      const offset = footprintOffset(print, x, z) * step * step;
      net += offset;
      dug += Math.min(offset, 0);
    }
  }
  return { net, dug };
}

test('a footprint stamp conserves sand: the rim holds what the print removes', () => {
  for (const angle of [0, 0.7, 2.4]) {
    const { net, dug } = integrate(angle);
    assert.ok(Math.abs(net) < Math.abs(dug) * 0.01, `net volume ${net} vs dug ${dug}`);
  }
});

test('wind fills footprints back in over time', () => {
  assert.equal(footprintStrength(0), 1);
  assert.ok(footprintStrength(60) < 1 && footprintStrength(60) > footprintStrength(600));
  assert.ok(footprintStrength(1200) < 0.001);
});
