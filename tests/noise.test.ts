import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { gradientNoise, hash2, height } from '../src/engine/world/noise.ts';

test('hash2 is a pure 32-bit function of its inputs', () => {
  assert.equal(hash2(3, -7, 7), hash2(3, -7, 7));
  assert.notEqual(hash2(3, -7, 7), hash2(3, -7, 8));
  assert.ok(hash2(-1, -1, 0xffffffff) >= 0 && hash2(-1, -1, 0xffffffff) < 2 ** 32);
});

test('gradient noise is zero on lattice points and bounded elsewhere', () => {
  const random = createRng(1);
  for (let i = 0; i < 2000; i++) {
    const x = Math.round((random() - 0.5) * 200);
    const y = Math.round((random() - 0.5) * 200);
    assert.ok(gradientNoise(x, y, 7) === 0);
    const value = gradientNoise(x + random(), y + random(), 7);
    assert.ok(Math.abs(value) <= 1, `noise ${value} out of range`);
  }
});

test('height is deterministic per seed and differs between seeds', () => {
  assert.equal(height(123.4, -56.7, 7), height(123.4, -56.7, 7));
  assert.notEqual(height(123.4, -56.7, 7), height(123.4, -56.7, 8));
});

test('height stays within the dune envelope and is continuous', () => {
  const random = createRng(2);
  for (let i = 0; i < 3000; i++) {
    const x = (random() - 0.5) * 20000;
    const z = (random() - 0.5) * 20000;
    const h = height(x, z, 7);
    assert.ok(h > -15 && h < 60, `height ${h} outside envelope`);
    assert.ok(Math.abs(height(x + 0.01, z, 7) - h) < 0.05, 'height jumps between neighbouring points');
  }
});
