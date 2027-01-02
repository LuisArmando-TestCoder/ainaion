/** @central A hoverboard drifts by its own momentum: the nose goes first, the ground decides how far the way follows, a curve costs speed, and the rider leans into it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { BOARD_GRIP, heldAside } from '../src/engine/physics/board-grip.ts';
import { HOVER, NO_RIDER_ASK, type RiderAsk, type RideState, setOff, slipOf, stepRide } from '../src/engine/physics/hover-ride.ts';

const STEP = 1 / 60;
const RADIUS = 420;
const RIGHT: Vec3 = [-1, 0, 0];
type Ground = keyof typeof BOARD_GRIP.holds;

function curve(ground: Ground, ask: Partial<RiderAsk>, seconds = 1.6, speed = 13): readonly RideState[] {
  const land = { gravity: 9.8, heightAt: () => RADIUS, holds: BOARD_GRIP.holds[ground] };
  const states = [setOff([0, RADIUS + HOVER.hangs.fast, 0], [0, 0, 1], [0, 0, speed])];
  for (let t = 0; t < seconds; t += STEP) states.push(stepRide(states.at(-1)!, { ...NO_RIDER_ASK, throttle: 1, ...ask }, land, STEP).state);
  return states;
}
const mostSlip = (states: readonly RideState[]): number => Math.max(...states.map((state) => Math.abs(slipOf(state))));

test('the nose turns first and the way follows, and the less a ground holds the longer the board slides on', () => {
  const early = curve('rock', { steer: 1 }, 0.2).at(-1)!;
  assert.ok(dot(early.nose, RIGHT) > dot(normalize(early.velocity), RIGHT) + 0.05);
  const [rock, sand, snow] = (['rock', 'sand', 'snow'] as const).map((ground) => mostSlip(curve(ground, { steer: 1 })));
  assert.ok(rock! < 0.35 && sand! > rock! && snow! > sand! + 0.2, [rock, sand, snow].map((slip) => slip!.toFixed(2)).join(' '));
});

test('no ground ever pushes the board aside harder than it can', () => {
  for (const ground of Object.keys(BOARD_GRIP.holds) as Ground[]) {
    const states = curve(ground, { steer: 1 });
    const most = BOARD_GRIP.holds[ground] * (1 + BOARD_GRIP.edge.gives);
    for (const [index, state] of states.slice(30).entries()) {
      const before = states[29 + index]!;
      const pushed = sub(state.velocity, before.velocity);
      const beside = normalize(sub(before.velocity, scale(before.nose, dot(before.velocity, before.nose))));
      assert.ok(length(pushed) === 0 || Math.abs(dot(pushed, beside)) / STEP < most + 6, `${ground} ${Math.abs(dot(pushed, beside)) / STEP}`);
    }
  }
  const asked = { holds: 20, sliding: 0, lean: 0 };
  assert.ok(heldAside({ ...asked, slip: 1 }) < heldAside({ ...asked, slip: 0 }));
  assert.ok(heldAside({ ...asked, slip: 0, lean: 0.6 }) > heldAside({ ...asked, slip: 0 }));
});

test('to the right is positive: the lean goes into the curve, the nose past the way', () => {
  for (const steer of [1, -1]) {
    const last = curve('grass', { steer }).at(-1)!;
    assert.ok(last.lean * steer > 0.2 && slipOf(last) * steer > 0.1);
    assert.ok(dot(last.up, cross(last.nose, normalize(last.at))) * steer > 0.2, 'the deck rolls into the curve');
  }
});

test('a drift costs speed and then lets go of the board without a jerk', () => {
  const states = [...curve('grass', { steer: 1, slides: true }, 1.6)];
  assert.ok(length(states.at(-1)!.velocity) < 12.5 && length(states.at(-1)!.velocity) > 8);
  states.forEach((state, index) => index === 0 || assert.ok(distanceBetween(state.nose, states[index - 1]!.nose) < 0.12));
});
