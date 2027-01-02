import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lowestOfEach } from '../src/engine/gpu/ground-spans.ts';
import { lookedAt, towardEye } from '../src/engine/gpu/light-trails-pass.ts';
import { dipsUnder, seaOver } from '../src/engine/gpu/terrain-pass.ts';
import { LIGHT_TRAILS, TRAIL_LOOKS } from '../src/engine/gpu/shaders/light-trails.wgsl.ts';
import type { Mat4 } from '../src/engine/math/mat4.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';

const CAMERA: Vec3 = [0, 4600, 0];
const ASPECT = 16 / 9;

function bankedBy(turn: number): Mat4 {
  const [sine, cosine] = [Math.sin(turn), Math.cos(turn)];
  return new Float32Array([cosine / ASPECT, sine, 0, 0, -sine / ASPECT, cosine, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

const near = (found: readonly number[], wanted: readonly number[]): void => found.forEach((value, index) => assert.ok(Math.abs(value - wanted[index]!) < 1e-6, `${found} is not ${wanted}`));

test('a trail of light runs straight down a level picture', () => near(towardEye(bankedBy(0), CAMERA, ASPECT), [0, 1]));

test('a trail of light keeps to the upright of the world when the eye banks', () => {
  const turn = 0.4;
  near(towardEye(bankedBy(turn), CAMERA, ASPECT), [-Math.sin(turn) / ASPECT, Math.cos(turn)]);
});

test('a trail of light has a way to run even when the eye looks straight down', () => {
  const downward = new Float32Array([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1]);
  assert.ok(towardEye(downward, CAMERA, ASPECT).every(Number.isFinite));
});

test('each pass of the trails fills all that the next one looks at, and no more than the water needs', () => {
  const water = { left: 0.3, top: 0.6, right: 0.4, bottom: 0.7 };
  const { from, to } = TRAIL_LOOKS.long;
  const level = lookedAt(water, [0, 1], TRAIL_LOOKS.long);
  assert.ok(level.top === 0 && level.bottom >= Math.min(1, water.bottom - from) - 1e-9);
  assert.ok(level.left > 0.28 && level.right < 0.42);
  const banked = lookedAt(water, [-0.3, 0.8], TRAIL_LOOKS.long);
  assert.ok(banked.right >= water.right + 0.3 * to && banked.left <= water.left + 0.3 * from);
});

test('land that lies wholly above the sea holds none of it', () => {
  assert.deepEqual([...lowestOfEach(new Float32Array([5, 3, 9, 1, 2, 8]), 3)], [3, 1]);
  assert.equal(dipsUnder({ lowest: 3 }, 2), false);
  assert.equal(dipsUnder({ lowest: 1 }, 2), true);
  assert.deepEqual(seaOver({ center: [0, 1, 0], angularRadius: 0.01 }, 4600), { middle: [0, 4600, 0], reach: 46 });
});

test('a trail fades for whoever looks down steeply, and its dashes are as fine close by as far away', () => {
  const { steep, ripples } = LIGHT_TRAILS;
  assert.ok(steep.from > Math.sin(0.28) && steep.full < 1 && steep.leaves < 0.25);
  assert.ok(ripples.metres / 2 ** ripples.finest < 0.05);
});
