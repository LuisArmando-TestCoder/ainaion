import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shieldedPose, shieldGoal, shieldNeed, SHIELD, stepShield, UNSHIELDED, windwardSide, type ShieldState } from '../src/engine/anim/shield.ts';
import { LIMB, REST_POSE } from '../src/engine/body/anatomy.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';

const STEP = 1 / 60;
const pose = REST_POSE;
const frame = frameOf(pose, 'chest');
const from = (ahead: number, right: number, speed: number): Vec3 => scale(normalize(add(scale(frame.forward, ahead), scale(frame.right, right))), -speed);

function held(wind: Vec3, seconds: number, start: ShieldState = UNSHIELDED, free = true): ShieldState {
  let state = start;
  for (let elapsed = 0; elapsed < seconds; elapsed += STEP) state = stepShield(state, wind, pose, free, STEP);
  return state;
}

test('a breeze leaves the arms alone and a gale in the face raises a hand', () => {
  assert.equal(shieldNeed(from(1, 0, 4), frame), 0);
  assert.equal(shieldNeed(from(1, 0, SHIELD.fullAt + 2), frame), 1);
  assert.deepEqual(shieldedPose(pose, held(from(1, 0, 4), 3), from(1, 0, 4)), pose);
  assert.ok(held(from(1, 0, 17), 3).raise > 0.95);
});

test('the hand on the side the wind comes from is the one raised', () => {
  assert.equal(held(from(1, 1, 17), 2).side, 'R');
  assert.equal(held(from(1, -1, 17), 2).side, 'L');
  assert.equal(windwardSide(from(1, 0.05, 17), frame, 'L'), 'L');
});

test('the raised hand sits between the face and the wind with the arm at its true length', () => {
  for (const wind of [from(1, 0.8, 17), from(1, -0.8, 17), from(0.2, 1, 17)]) {
    const state = held(wind, 4);
    const shielded = shieldedPose(pose, state, wind);
    const wrist = shielded[`wrist${state.side}`];
    const elbow = shielded[`elbow${state.side}`];
    const shoulder = shielded[`shoulder${state.side}`];
    const toWind = normalize(scale(wind, -1));
    assert.ok(dot(sub(wrist, pose.head), toWind) > 0.1, 'the hand must be upwind of the head');
    assert.ok(Math.abs(wrist[1] - pose.head[1]) < 0.2, 'the hand must be at face height');
    assert.ok(Math.abs(length(sub(elbow, shoulder)) - LIMB.upperArm) < 0.02);
    assert.ok(Math.abs(length(sub(wrist, elbow)) - LIMB.forearm) < 0.02);
    assert.ok(length(sub(wrist, shieldGoal(pose, wind, state.side))) < 0.12);
    const other = state.side === 'R' ? 'L' : 'R';
    assert.deepEqual(shielded[`wrist${other}`], pose[`wrist${other}`]);
  }
});

test('the hand does not swap sides while it is up, and comes down when the wind drops', () => {
  const up = held(from(1, 1, 17), 3);
  assert.equal(held(from(1, -1, 17), 0.5, up).side, 'R');
  const swapped = held(from(1, -1, 17), 5, up);
  assert.equal(swapped.side, 'L');
  assert.ok(swapped.raise > 0.9, 'after lowering, the other hand goes up');
  const down = held(from(1, -1, 4), 5, up);
  assert.ok(down.raise < 0.02);
  assert.equal(held(from(1, -1, 17), 2, down).side, 'L');
});

test('wind from behind or a swimming body raises no hand', () => {
  assert.equal(shieldNeed(from(-1, 0.2, 17), frame), 0);
  assert.ok(held(from(1, 0, 17), 3, UNSHIELDED, false).raise < 1e-6);
});
