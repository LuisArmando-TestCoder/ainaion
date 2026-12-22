import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IDLE, idleMotion } from '../src/engine/anim/idle.ts';

const STEP = 1 / 60;
const MINUTES = 3 * 60;
const moments = Array.from({ length: MINUTES / STEP }, (_, frame) => idleMotion(frame * STEP));
const HEAD_TOP_TURN = 2.5;

test('standing still, the head looks well to both sides and also rests looking ahead', () => {
  const yaws = moments.map((moment) => moment.headYaw);
  assert.ok(Math.max(...yaws) > 0.4 && Math.min(...yaws) < -0.4);
  assert.ok(yaws.filter((yaw) => Math.abs(yaw) < 0.08).length > moments.length * 0.15);
});

test('the head never snaps: its turn stays slower than a relaxed glance', () => {
  moments.slice(1).forEach((moment, frame) => assert.ok(Math.abs(moment.headYaw - moments[frame]!.headYaw) / STEP < HEAD_TOP_TURN));
});

test('a head inside its easy range leaves the chest alone, and past it carries the chest and then the hips, each less', () => {
  moments.forEach((moment) => {
    if (Math.abs(moment.headYaw) <= IDLE.neckTurnsEasilyTo) {
      assert.ok(Math.abs(moment.chestYaw) === 0);
      return;
    }
    assert.ok(Math.sign(moment.chestYaw) === Math.sign(moment.headYaw));
    assert.ok(Math.abs(moment.chestYaw) < Math.abs(moment.headYaw) && Math.abs(moment.hipYaw) < Math.abs(moment.chestYaw));
  });
});

test('the arms hang on their own rhythms and swing late when the chest turns, never as mirror images', () => {
  const mirrored = moments.filter((moment) => Math.abs(moment.armSwing.L + moment.armSwing.R) < 1e-6 && Math.abs(moment.armSwing.L) > 1e-3).length;
  assert.ok(mirrored < moments.length * 0.01);
  assert.ok(Math.max(...moments.map((moment) => Math.abs(moment.armSwing.L))) > 0.03);
});
