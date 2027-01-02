import assert from 'node:assert/strict';
import { test } from 'node:test';
import { towardEye } from '../src/engine/gpu/light-trails-pass.ts';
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
