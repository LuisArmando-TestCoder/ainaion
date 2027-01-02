/** @central A hoverboard over water rides lower and softer than over land, its jet takes a moment to fill and lifts the nose, and leaves from under the tail, where nothing is built. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, length, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { hoverboardBody } from '../src/engine/physics/board-body.ts';
import { HOVER, NO_RIDER_ASK, type RideLand, type RideState, setOff, stepRide } from '../src/engine/physics/hover-ride.ts';
import { BOARD_NOZZLE } from '../src/engine/physics/thrust.ts';
import { BOARD_AT } from '../src/engine/gpu/rowboat-pass.ts';
import { rowboatWgsl } from '../src/engine/gpu/shaders/rowboat.wgsl.ts';
import { HOVERBOARD } from '../src/engine/world/hoverboard.ts';

const STEP = 1 / 60;
const RADIUS = 420;

function ride(isWaterAt: (second: number) => boolean, throttle: number, seconds: number, speed = 0): readonly RideState[] {
  const land = (second: number): RideLand => ({ gravity: 9.8, heightAt: () => RADIUS, isWater: isWaterAt(second) });
  const states = [setOff([0, RADIUS + HOVER.hangs.still, 0], [0, 0, 1], [0, 0, speed])];
  for (let t = 0; t < seconds; t += STEP) states.push(stepRide(states.at(-1)!, { ...NO_RIDER_ASK, throttle }, land(t), STEP).state);
  return states;
}
const high = ({ at }: RideState): number => length(at) - RADIUS;
const noseUp = ({ nose, at }: RideState): number => dot(nose, normalize(at));

test('the board hangs lower over water than over land, at rest and at speed, and never touches it', () => {
  for (const [throttle, hangs] of [[0, HOVER.hangs.still], [1, HOVER.hangs.fast]] as const) {
    const [land, water] = [ride(() => false, throttle, 8), ride(() => true, throttle, 8)];
    assert.ok(high(water.at(-1)!) < high(land.at(-1)!) * 0.8, `${high(water.at(-1)!)} under ${high(land.at(-1)!)}`);
    assert.ok(Math.min(...water.map(high)) > HOVER.clears && high(water.at(-1)!) < hangs);
  }
});

test('a shore is crossed without a jerk, out and back', () => {
  const states = ride((second) => second > 2 && second < 4, 1, 6, 13);
  const sinks = states.slice(1).map((state, index) => (high(state) - high(states[index]!)) / STEP);
  assert.ok(Math.max(...sinks.slice(60).map(Math.abs)) < 1, `${Math.max(...sinks.slice(60).map(Math.abs))} m/s`);
});

test('the jet takes a moment to fill, then pushes harder than the field does over land, and lifts the nose', () => {
  const [land, water] = [ride(() => false, 1, 6), ride(() => true, 1, 6)];
  const after = (states: readonly RideState[], seconds: number): number => length(states[Math.round(seconds / STEP)]!.velocity);
  assert.ok(after(water, 0.5) < after(land, 0.5) && after(water, 2.6) > after(land, 2.6), [0.5, 2.6].map((at) => `${after(water, at)} ${after(land, at)}`).join(', '));
  assert.ok(length(water.at(-1)!.velocity) <= HOVER.paces.cruises + 0.01);
  assert.ok(noseUp(water[120]!) > 0.05 && Math.abs(noseUp(land[120]!)) < 0.03, `${noseUp(water[120]!)} ${noseUp(land[120]!)}`);
});

test('the jet leaves from under the tail, clear of the board, and no pipe is built there', () => {
  const outsideAt = (at: Vec3): number => hoverboardBody.outside(at, 1);
  const { at: [x, y, z], wide } = BOARD_NOZZLE;
  assert.ok(Math.abs(z) <= HOVERBOARD.long / 2 && outsideAt([x, y, z]) > wide / 2);
  assert.ok(outsideAt([x, -0.05, z + 0.08]) > 0.01);
});

test('no board is taken for a hull in the water, so no weed grows on it', () => {
  assert.match(rowboatWgsl('', BOARD_AT), new RegExp(`index < ${BOARD_AT}u && index % 3u == 0u`));
});
