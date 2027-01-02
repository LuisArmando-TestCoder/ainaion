import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fireBodyOf, flameOn, joinedFires } from '../src/engine/mappings/fire/index.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';

const GROUND = 3000;
const limb = (aside: number, from: number, to: number) => flameOn('hearth', [aside, GROUND + from, 0], [aside, GROUND + to, 0]);

test('a flame between two fires makes them one, whichever was lit first', () => {
  const [left, right, between] = [limb(-0.35, 0, 0.1), limb(0.35, 0, 0.1), limb(0, 0, 0.1)];
  for (const lit of [[left, right, between], [between, left, right]]) assert.equal(joinedFires(lit ).length, 1);
});

test('fires that stand apart stay apart', () => {
  assert.equal(joinedFires([limb(0, 0, 0.1), limb(4, 0, 0.1)]).length, 2);
});

test('the box of a fire holds every root and the top of every flame', () => {
  const limbs = [limb(-0.3, 0, 0.8), limb(0.3, 0.4, 1.5)];
  const { middle, half } = fireBodyOf(limbs);
  const SLACK = 1e-3;
  const HALF_ALONG = [2, 1, 0];
  const holds = (at: Vec3): boolean => at.every((value, axis) => Math.abs(value - middle[axis]!) <= half[HALF_ALONG[axis]!]! + SLACK);
  for (const { from, to, tall } of limbs) for (const at of [from, to, [to[0], to[1] + tall, to[2]]] as Vec3[]) assert.ok(holds(at));
});
