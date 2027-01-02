/** @central The rigging engine by itself, without any being of the world: a turn is shared by the joints that can help and no joint goes past its lock, a spring stays calm in a long step, a shoved trunk comes back over its feet, the foot on the side of the fall is the one that steps, and what moves less than a pixel is dropped. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catchingFoot, type Hinge, hungLimb, outsideOf, restingCarriage, restingChain, sharedTurn, shiftOf, sprungTo, steppedCarriage, steppedChain, stillMoves, turnsOf, weightAside, wholeTurn, GIANT_BIRD, PERSON } from '../src/engine/mappings/rigging/index.ts';
import type { Vec3 } from '../src/engine/math/index.ts';

const STEP = 1 / 60;
const hinge = (most: number, rate: number): Hinge => ({ least: -most, most, rate, damping: 0.8 });
const NECK_CHEST_HIPS = [hinge(0.8, 10), hinge(0.3, 6), hinge(0.2, 4)];
const SQUARE: readonly Vec3[] = [[0.3, 0, 0.1], [0.3, 0, -0.1], [-0.3, 0, 0.1], [-0.3, 0, -0.1]];

test('the joints behind help more the nearer the first one is to its end, and none goes past its lock', () => {
  const helped = (wish: number): number => 1 - sharedTurn(wish, NECK_CHEST_HIPS).turns[0]! / wish;
  assert.ok(helped(0.1) < 0.1 && helped(0.6) > helped(0.1) && helped(1.2) > helped(0.6));
  for (const wish of [-9, -1.1, -0.2, 0, 0.2, 1.1, 9]) {
    const { turns, left } = sharedTurn(wish, NECK_CHEST_HIPS);
    turns.forEach((turn, index) => assert.ok(Math.abs(turn) <= NECK_CHEST_HIPS[index]!.most));
    assert.ok(Math.abs(turns.reduce((sum, turn) => sum + turn, left) - wish) < 1e-9);
  }
});

test('the head arrives first, makes up for a slow chest, and the whole chain ends on what it looks at', () => {
  let chain = restingChain(NECK_CHEST_HIPS);
  let early: readonly number[] = [];
  for (let step = 0; step < 240; step++) {
    chain = steppedChain(chain, NECK_CHEST_HIPS, 0.9, STEP);
    if (step === 12) early = turnsOf(chain);
    turnsOf(chain).forEach((turn, index) => assert.ok(Math.abs(turn) <= NECK_CHEST_HIPS[index]!.most + 1e-9));
  }
  assert.ok(early[0]! > 3 * early[1]!);
  assert.ok(Math.abs(wholeTurn(chain) + chain.left - 0.9) < 1e-3);
});

test('a stiff spring stays calm in a long step', () => {
  let spring = { value: 0, speed: 0 };
  for (let step = 0; step < 50; step++) {
    spring = sprungTo(spring, 1, { rate: 200, damping: 0.1 }, 0.1);
    assert.ok(Math.abs(spring.value) < 2.1);
  }
  assert.ok(Math.abs(spring.value - 1) < 0.01);
});

test('a trunk goes on when the feet stop, never too far, and comes back over them', () => {
  const build = GIANT_BIRD.carriage;
  const at = (speed: number) => ({ speed: [speed, 0, 0] as Vec3, ground: 0, leans: null });
  let carriage = steppedCarriage(restingCarriage(0), at(3), build, STEP);
  let farthest = 0;
  for (let step = 0; step < 240; step++) {
    carriage = steppedCarriage(carriage, at(0), build, STEP);
    farthest = Math.max(farthest, shiftOf(carriage, build)[0]);
  }
  assert.ok(farthest > 0.03 && farthest <= build.farthest);
  assert.ok(Math.abs(shiftOf(carriage, build)[0]) < 1e-3);
});

test('the foot on the side of the fall steps, and only when the weight has left the feet', () => {
  const standing = SQUARE.map((at) => ({ at, isDown: true }));
  assert.equal(catchingFoot(standing, [0, 0, 0.05], GIANT_BIRD.catching), null);
  const step = catchingFoot(standing, [0.1, 0, 0.25], GIANT_BIRD.catching)!;
  assert.ok(SQUARE[step.foot]![2] > 0 && step.by[2] > 0.1);
  assert.ok(Math.abs(outsideOf(SQUARE, [0, 0, 0.25])[2] - 0.15) < 1e-9);
  const lifted = standing.map((foot, index) => ({ ...foot, isDown: index > 1 }));
  assert.equal(catchingFoot(lifted, [0.1, 0, 0.5], GIANT_BIRD.catching), null);
});

test('a motion smaller than a pixel is dropped, and a larger one farther off', () => {
  assert.equal(stillMoves(0.05, 1), 1);
  assert.equal(stillMoves(0.05, 200), 0);
  assert.ok(stillMoves(0.5, 200) > 0);
});

test('the weight goes under what still holds, and a free limb swings as slowly as its length asks for and comes to rest', () => {
  const hands = (left: number, right: number): number => weightAside([{ aside: -0.2, bears: left }, { aside: 0.2, bears: right }]);
  assert.deepEqual([hands(1, 1), hands(0, 1), hands(1, 0), hands(0, 0)].map((metres) => Number(metres.toFixed(6))), [0, 0.2, -0.2, 0]);
  const pull: Vec3 = [0, -9.8, 0];
  let arm = { value: [0.3, -0.954, 0] as Vec3, speed: [0, 0, 0] as Vec3 };
  const through: number[] = [];
  for (let second = 0; second < 12; second += STEP) {
    const next = hungLimb(arm, pull, PERSON.hangs.arm, STEP);
    if (Math.sign(next.value[0]) !== Math.sign(arm.value[0])) through.push(second);
    arm = next;
  }
  const halfBeat = through[1]! - through[0]!;
  assert.ok(halfBeat > 0.5 && halfBeat < 1, `it swings across in ${halfBeat.toFixed(2)} s`);
  assert.ok(Math.abs(arm.value[0]) < 0.01);
});
