import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { noonUnder, sunOnScreen } from '../src/engine/gpu/finish-pass.ts';
import { offsetInView, offsetLens, pixelOffset, sameShot, TEMPORAL, wayBack } from '../src/engine/gpu/temporal.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite, type Mat4 } from '../src/engine/math/mat4.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';

const EYE: Vec3 = [433, 2, 1];
const viewProjection = multiply(perspectiveReversedInfinite(1, 16 / 9, 0.05), lookAt(EYE, [433, 2, -9], [1, 0, 0]));
const lens = { viewProjection, inverseViewProjection: invert(viewProjection) };

function project(m: Mat4, p: Vec3): [number, number] {
  const row = (r: number): number => m[r]! * p[0] + m[4 + r]! * p[1] + m[8 + r]! * p[2] + m[12 + r]!;
  return [row(0) / row(3), row(1) / row(3)];
}

test('each frame looks from inside its own pixel and a full round is centred', () => {
  const offsets = Array.from({ length: TEMPORAL.offsets }, (_, frame) => pixelOffset(frame));
  for (const [x, y] of offsets) assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5);
  for (const axis of [0, 1] as const) assert.ok(Math.abs(offsets.reduce((sum, offset) => sum + offset[axis], 0) / offsets.length) < 0.1);
  assert.equal(new Set(offsets.map(String)).size, offsets.length);
});

test('an offset lens moves the whole picture by exactly the offset', () => {
  const offset = offsetInView(3, 1280, 720);
  const moved = offsetLens(lens, offset);
  for (const p of [[430, 0, -5], [440, 8, -60], [433, -20, -300]] as Vec3[]) {
    const before = project(lens.viewProjection, p);
    const after = project(moved.viewProjection, p);
    assert.ok(Math.abs(after[0] - before[0] - offset[0]) < 1e-4);
    assert.ok(Math.abs(after[1] - before[1] - offset[1]) < 1e-4);
  }
});

test('the inverse of an offset lens still undoes it', () => {
  const moved = offsetLens(lens, offsetInView(5, 640, 360));
  const identity = multiply(moved.inverseViewProjection, moved.viewProjection);
  identity.forEach((value, index) => assert.ok(Math.abs(value - (index % 5 === 0 ? 1 : 0)) < 2e-2, `${index}: ${value}`));
});

test('while nothing moves, every pixel finds its own past, so the settled picture never trembles', () => {
  const { inverseViewProjection, previousViewProjection } = wayBack(lens, { viewProjection });
  const back = multiply(previousViewProjection, inverseViewProjection);
  for (const [x, y] of [[0, 0], [-0.8, 0.6], [0.9, -0.9]] as const) {
    for (const depth of [0.001, 0.05]) {
      const [wasX, wasY] = project(back, [x, y, depth]);
      assert.ok(Math.abs(wasX - x) < 1e-4 && Math.abs(wasY - y) < 1e-4, `${wasX - x}, ${wasY - y}`);
    }
  }
});

test('the picture is settled through the steady lens, never the offset one', () => {
  const [renderer, finish] = ['renderer', 'finish-pass'].map((file) => readFileSync(`src/engine/gpu/${file}.ts`, 'utf8'));
  assert.match(renderer!, /finishShot = \{ steady: \{ viewProjection: view\.viewProjection, inverseViewProjection: view\.inverseViewProjection \}/);
  assert.ok(!finish!.includes('offsetLens'));
});

test('walking keeps the past, a jump through a portal drops it', () => {
  assert.ok(sameShot(EYE, [433, 2.4, 1]));
  assert.ok(!sameShot(EYE, [433, 40, 1]));
});

test('shafts appear only toward a risen sun', () => {
  const ahead = sunOnScreen(viewProjection, EYE, [0.3, 0, -0.95]);
  assert.ok(ahead[2] > 0.9 && ahead[1] < 0.5);
  assert.equal(sunOnScreen(viewProjection, EYE, [0.3, 0, 0.95])[2], 0);
  assert.equal(sunOnScreen(viewProjection, EYE, [-0.3, 0, -0.95])[2], 0);
});

test('the stronger glow of noon needs a high sun, open ground and no roof', () => {
  const [eye, noon, dusk, night] = [[0, 422, 0], [0, 1, 0], [Math.sqrt(0.99), 0.1, 0], [0, -1, 0]] as const;
  assert.equal(noonUnder(eye, noon, 2, 0), 1);
  for (const sun of [dusk, night]) assert.equal(noonUnder(eye, sun, 2, 0), 0);
  assert.equal(noonUnder(eye, noon, -4, 0), 0);
  assert.equal(noonUnder(eye, noon, 2, 1), 0);
  assert.ok(noonUnder(eye, noon, -1, 0) > 0.5);
});
