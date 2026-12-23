import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { gradientNoise3, gradientNoiseDerivative3, hash3 } from '../src/engine/world/noise.ts';
import { surfaceHeight } from '../src/engine/world/ground.ts';
import { craters } from '../src/engine/world/terrain.ts';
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

test('surface height is deterministic per seed, inside the terrain envelope, and continuous', () => {
  const random = createRng(2);
  const ceiling = PLANET.terrainCeiling;
  for (let i = 0; i < 3000; i++) {
    const z = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - z * z) * PLANET.radius;
    const p: [number, number, number] = [ring * Math.cos(angle), ring * Math.sin(angle), z * PLANET.radius];
    const h = surfaceHeight(...p, 7);
    assert.equal(h, surfaceHeight(...p, 7));
    assert.ok(h > 0 && h < ceiling, `height ${h} outside envelope`);
    assert.ok(Math.abs(surfaceHeight(p[0] + 0.01, p[1], p[2], 7) - h) < 0.05, 'height jumps between neighbouring points');
  }
  assert.notEqual(surfaceHeight(10, 120, -40, 7), surfaceHeight(10, 120, -40, 8));
});

test('analytic noise derivative matches finite differences', () => {
  const random = createRng(4);
  const step = 1e-4;
  for (let i = 0; i < 500; i++) {
    const p: [number, number, number] = [random() * 60 - 30, random() * 60 - 30, random() * 60 - 30];
    const [value, ...gradient] = gradientNoiseDerivative3(...p, 9);
    assert.ok(Math.abs(value - gradientNoise3(...p, 9)) < 1e-12, 'derivative noise disagrees with plain noise');
    for (let axis = 0; axis < 3; axis++) {
      const ahead = [...p] as [number, number, number];
      const behind = [...p] as [number, number, number];
      ahead[axis]! += step;
      behind[axis]! -= step;
      const slope = (gradientNoiseDerivative3(...ahead, 9)[0] - gradientNoiseDerivative3(...behind, 9)[0]) / (2 * step);
      assert.ok(Math.abs(slope - gradient[axis]!) < 1e-5, `axis ${axis}: ${slope} vs ${gradient[axis]}`);
    }
  }
});

test('craters have compact support so neighbouring cells never cut them off', () => {
  const random = createRng(5);
  for (let i = 0; i < 2000; i++) {
    const p: [number, number, number] = [random() * 400 - 200, random() * 400 - 200, random() * 400 - 200];
    const h = craters(...p, 7);
    assert.ok(Number.isFinite(h));
    assert.ok(Math.abs(craters(p[0] + 0.01, p[1], p[2], 7) - h) < 0.02, 'crater field jumps');
  }
});
