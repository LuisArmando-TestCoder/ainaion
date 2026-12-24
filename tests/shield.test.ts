import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shieldedPose, shieldGoal, shieldNeed, SHIELD, stepShield, UNSHIELDED, windwardSide, type ShieldState } from '../src/engine/anim/shield.ts';
import { LIMB, REST_POSE, type BodyPose } from '../src/engine/body/anatomy.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { JOINT_LIMITS, limitExcess } from '../src/engine/body/joint-limits.ts';
import { add, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';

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

const degrees = (value: number): number => (value * Math.PI) / 180;
const windFrom = (angle: number, speed: number): Vec3 => from(Math.cos(degrees(angle)), Math.sin(degrees(angle)), speed);
const WIND_ANGLES = [-110, -90, -60, -30, 0, 30, 60, 90, 110];
const RAISES = Array.from({ length: 20 }, (_, index) => (index + 1) / 20);

test('halfway up or down the forearm and the hand keep their length, in any wind', () => {
  for (const angle of WIND_ANGLES) {
    for (const raise of RAISES) {
      const shielded = shieldedPose(pose, { raise, braced: true, side: 'R', other: 0 }, windFrom(angle, 17));
      const forearm = length(sub(shielded.wristR, shielded.elbowR));
      const hand = length(sub(shielded.handR, shielded.wristR));
      assert.ok(Math.abs(forearm - LIMB.forearm) < 0.02, `forearm ${forearm.toFixed(3)} m at ${raise} in wind from ${angle}`);
      assert.ok(Math.abs(hand - LIMB.hand) < 0.02, `hand ${hand.toFixed(3)} m at ${raise} in wind from ${angle}`);
    }
  }
});

test('the shielding arm asks for no angle its joints cannot reach, so nothing fights it', () => {
  const arm = JOINT_LIMITS.filter((limit) => /^(shoulder|elbow|wrist)R$/.test(limit.pivot));
  for (const angle of WIND_ANGLES) {
    for (const raise of RAISES) {
      const shielded = shieldedPose(pose, { raise, braced: true, side: 'R', other: 0 }, windFrom(angle, 17));
      arm.forEach((limit) => assert.ok(limitExcess(shielded, limit) < 0.01, `${limit.pivot} past its limit at ${raise} in wind from ${angle}`));
    }
  }
});

test('the hand never jumps between frames on the way up, held, or on the way down', () => {
  for (const angle of WIND_ANGLES) {
    let state = UNSHIELDED;
    const path: BodyPose[] = [];
    for (let frameIndex = 0; frameIndex < 420; frameIndex++) {
      const wind = windFrom(angle, frameIndex < 180 ? 17 : 4);
      state = stepShield(state, wind, pose, true, STEP);
      path.push(shieldedPose(pose, state, wind));
    }
    const hand = `hand${state.side}` as const;
    path.slice(1).forEach((now, index) => {
      const moved = length(sub(now[hand], path[index]![hand]));
      assert.ok(moved < 0.09, `the hand jumped ${(moved * 1000).toFixed(0)} mm in frame ${index + 1} of a wind from ${angle}`);
    });
  }
});

test('a wind that gusts around its threshold does not leave the hand hovering halfway', () => {
  let state = UNSHIELDED;
  let halfway = 0;
  for (let elapsed = 0; elapsed < 60; elapsed += STEP) {
    state = stepShield(state, windFrom(0, 11.5 + 1.2 * Math.sin(elapsed * 2)), pose, true, STEP);
    halfway += state.raise > 0.2 && state.raise < 0.8 ? STEP : 0;
  }
  assert.ok(halfway < 2, `${halfway.toFixed(1)} s halfway`);
});

function armSwung(angle: number): BodyPose {
  const turned = (joint: 'elbowR' | 'wristR' | 'handR'): Vec3 => add(pose.shoulderR, rotateAround(sub(pose[joint], pose.shoulderR), frame.right, degrees(angle)));
  return { ...pose, elbowR: turned('elbowR'), wristR: turned('wristR'), handR: turned('handR') };
}

test('wherever a walking arm hangs, the hand is raised along one unbroken path', () => {
  for (const swing of [-40, -20, 0, 20, 40]) {
    for (const angle of WIND_ANGLES) {
      const handAt = (raise: number): Vec3 => shieldedPose(armSwung(swing), { raise, braced: true, side: 'R', other: 0 }, windFrom(angle, 17)).handR;
      for (let raise = 0.01; raise < 0.99; raise += 0.01) {
        const moved = length(sub(handAt(raise + 0.01), handAt(raise)));
        assert.ok(moved < 0.03, `${(moved * 1000).toFixed(0)} mm at ${raise.toFixed(2)}, arm swung ${swing}, wind from ${angle}`);
      }
    }
  }
});

test('against the storm of the tree both hands go up, one like the other, and both come down again', () => {
  const wind = from(1, 0.1, 20);
  let state = UNSHIELDED;
  let before = shieldedPose(pose, state, wind);
  for (let elapsed = 0; elapsed < 8; elapsed += STEP) {
    state = stepShield(state, elapsed < 4 ? wind : from(1, 0.1, 3), pose, true, STEP, true);
    const now = shieldedPose(pose, state, wind);
    for (const hand of ['handL', 'handR'] as const) assert.ok(length(sub(now[hand], before[hand])) < 0.09, `${hand} jumped`);
    before = now;
    if (Math.abs(elapsed - 3.9) > STEP) continue;
    assert.ok(state.raise > 0.95 && state.other > 0.95);
    JOINT_LIMITS.filter((limit) => /^(shoulder|elbow|wrist)[LR]$/.test(limit.pivot)).forEach((limit) => assert.ok(limitExcess(now, limit) < 0.01, `${limit.pivot} past its limit`));
    for (const side of ['L', 'R'] as const) assert.ok(Math.abs(now[`wrist${side}`][1] - pose.head[1]) < 0.2, `hand ${side} is not at the face`);
  }
  assert.ok(state.raise < 0.02 && state.other < 0.02);
});
