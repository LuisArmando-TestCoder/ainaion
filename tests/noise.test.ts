import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { gradientNoise3, hash3, surfaceHeight } from '../src/engine/world/noise.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

test('hash3 is a pure 32-bit function of its inputs', () => {
  assert.equal(hash3(3, -7, 2, 7), hash3(3, -7, 2, 7));
  assert.notEqual(hash3(3, -7, 2, 7), hash3(3, -7, 2, 8));
  const h = hash3(-1, -1, -1, 0xffffffff);
  assert.ok(h >= 0 && h < 2 ** 32);
});

test('3D gradient noise is zero on lattice points and bounded elsewhere', () => {
  const random = createRng(1);
  for (let i = 0; i < 2000; i++) {
    const [x, y, z] = [0, 0, 0].map(() => Math.round((random() - 0.5) * 200)) as [number, number, number];
    assert.ok(gradientNoise3(x, y, z, 7) === 0);
    const value = gradientNoise3(x + random(), y + random(), z + random(), 7);
    assert.ok(Math.abs(value) <= 1, `noise ${value} out of range`);
  }
});

test('surface height is deterministic per seed, bounded by the column, and continuous', () => {
  const random = createRng(2);
  const ceiling = PLANET.layers * PLANET.layerHeight;
  for (let i = 0; i < 3000; i++) {
    const z = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - z * z) * PLANET.radius;
    const p: [number, number, number] = [ring * Math.cos(angle), ring * Math.sin(angle), z * PLANET.radius];
    const h = surfaceHeight(...p, 7);
    assert.equal(h, surfaceHeight(...p, 7));
    assert.ok(h > -ceiling && h < ceiling * 2, `height ${h} outside envelope`);
    assert.ok(Math.abs(surfaceHeight(p[0] + 0.01, p[1], p[2], 7) - h) < 0.05, 'height jumps between neighbouring points');
  }
  assert.notEqual(surfaceHeight(10, 120, -40, 7), surfaceHeight(10, 120, -40, 8));
});
