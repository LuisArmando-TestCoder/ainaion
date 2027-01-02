import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cross, dot, length, normalize, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { HOVER, NO_RIDER_ASK, type RiderAsk, type RideLand, type RideState, setOff, stepRide } from '../src/engine/physics/hover-ride.ts';
import { smoothstep } from '../src/engine/math/smoothstep.ts';
import { rolledOver } from '../src/engine/physics/skate-field.ts';

const RADIUS = 420;
const STEP = 1 / 60;
const AHEAD: RiderAsk = { ...NO_RIDER_ASK, throttle: 1 };

const alongOf = (direction: Vec3): number => Math.atan2(direction[2], direction[1]) * RADIUS;
const landWith = (rises: (along: number, aside: number) => number): RideLand => ({ gravity: 9.8, heightAt: (direction) => RADIUS + rises(alongOf(direction), normalize(direction)[0] * RADIUS) });
const FLAT = landWith(() => 0);

interface Outing {
  readonly states: readonly RideState[];
  readonly last: RideState;
  readonly struck: number;
}

function rideOver(land: RideLand, seconds: number, ask: (second: number) => RiderAsk, start: RideState = setOff([0, RADIUS + 0.34, 0], [0, 0, 1])): Outing {
  const states = [start];
  let struck = 0;
  for (let second = 0; second < seconds; second += STEP) {
    const next = stepRide(states[states.length - 1]!, ask(second), land, STEP);
    struck = Math.max(struck, next.struck);
    states.push(next.state);
  }
  return { states, last: states[states.length - 1]!, struck };
}

const speedOf = ({ velocity }: RideState): number => length(velocity);
const risen = ({ at }: RideState): number => length(at) - RADIUS;

test('left alone it hangs still at its own height, and a push down makes it bob and settle', () => {
  const pushed = rideOver(FLAT, 4, () => NO_RIDER_ASK, setOff([0, RADIUS + 0.34, 0], [0, 0, 1], [0, -1.2, 0]));
  const heights = pushed.states.map(risen);
  assert.ok(Math.min(...heights) > HOVER.clears && Math.min(...heights) < 0.3, `it sinks to ${Math.min(...heights).toFixed(2)} m`);
  assert.ok(Math.max(...heights) > HOVER.hangs.still + 0.01, 'it comes back past its own height');
  assert.ok(Math.abs(risen(pushed.last) - HOVER.hangs.still) < 0.01 && speedOf(pushed.last) < 0.05);
});

test('the speed eases in and out on a smoothstep: it ends at the top, never above it, and gains most half way', () => {
  const { top, cruises, gathersIn, stopsIn } = HOVER.paces;
  const { states, last } = rideOver(FLAT, 12, () => ({ ...AHEAD, surges: true }));
  assert.ok(speedOf(last) > top * 0.98 && Math.max(...states.map(speedOf)) <= top * 1.01, `it ends at ${speedOf(last).toFixed(1)} m/s`);
  const speedAt = (share: number): number => speedOf(states[Math.round((share * gathersIn) / STEP)]!);
  for (const share of [0.25, 0.5, 0.75]) assert.ok(Math.abs(speedAt(share) - top * smoothstep(0, 1, share)) < 0.6, `${speedAt(share).toFixed(1)} m/s after ${share} of the way`);
  const braked = rideOver(FLAT, stopsIn * 0.9, () => ({ ...NO_RIDER_ASK, throttle: -1 }), last);
  assert.ok(speedOf(braked.states[6]!) > top * 0.9 && speedOf(braked.last) < 1);
  assert.ok(Math.abs(speedOf(rideOver(FLAT, 12, () => AHEAD).last) - cruises) < 0.2);
  assert.ok(Math.max(...states.map(risen)) < 2);
});

test('the smoothed land never lies under the real one, and is the land itself for a small bowl', () => {
  const profile = Array.from({ length: 81 }, (_, index) => [(index - 40) / 4, index > 60 ? 3 : 0] as const);
  const [wide, tight] = [rolledOver(profile, 12), rolledOver(profile, 0.3)];
  profile.forEach(([along, height]) => assert.ok(wide(along) >= height - 1e-6));
  assert.ok(wide(3) > 0.3 && tight(3) < 0.05, `${wide(3).toFixed(2)} m against ${tight(3).toFixed(2)} m`);
});

test('a wall across the way is a ramp: a fast rider goes up it and over, a slow one comes back down, and neither strikes it', () => {
  const wall = landWith((along) => (along > 60 && along < 140 ? 12 : 0));
  const fast = rideOver(wall, 7, () => ({ ...AHEAD, surges: true }), setOff([0, RADIUS + 0.5, 0], [0, 0, 1], [0, 0, 18]));
  assert.ok(Math.max(...fast.states.map(risen)) > 12 && alongOf(fast.last.at) > 70, `it got to ${alongOf(fast.last.at).toFixed(0)} m and ${Math.max(...fast.states.map(risen)).toFixed(1)} m up`);
  assert.ok(fast.struck < 1, `it struck at ${fast.struck.toFixed(1)} m/s`);
  const tall = landWith((along) => (along > 60 ? 40 : 0));
  const slow = rideOver(tall, 8, () => NO_RIDER_ASK, setOff([0, RADIUS + 0.5, 0], [0, 0, 1], [0, 0, 10]));
  assert.ok(Math.max(...slow.states.map(risen)) < 16);
  slow.states.forEach((state) => assert.ok(alongOf(state.at) < 60.5));
});

test('a slide keeps its speed, lets the nose run ahead of the way and is paid back as a surge', () => {
  const drifting = rideOver(FLAT, 3.5, (second) => ({ ...AHEAD, steer: second < 2.2 ? 1 : 0, slides: second < 2.2 }), setOff([0, RADIUS + 0.5, 0], [0, 0, 1], [0, 0, 13]));
  const slips = drifting.states.map(({ velocity, nose, up }) => Math.acos(Math.min(1, dot(normalize(tangentPart(velocity, up)), nose))));
  assert.ok(Math.max(...slips) > 0.5 && Math.max(...slips) < 1.2, `it slips ${Math.max(...slips).toFixed(2)}`);
  assert.ok(Math.min(...drifting.states.map(speedOf)) > 9, `slowest ${Math.min(...drifting.states.map(speedOf)).toFixed(1)}`);
  assert.ok(Math.max(...drifting.states.map(({ surging }) => surging)) > 0.3);
  const side = cross([0, 1, 0], [0, 0, 1]);
  assert.ok(dot(drifting.last.at, side) < -5, 'steering right goes right');
});

test('a held crouch leaps higher than a tap, and half a turn in the air lands riding the other way', () => {
  const leapt = (held: number): number => Math.max(...rideOver(FLAT, 3, (second) => ({ ...AHEAD, crouches: second < held })).states.map(risen));
  assert.ok(leapt(0.6) > leapt(0.05) + 1, `${leapt(0.6).toFixed(1)} m against ${leapt(0.05).toFixed(1)} m`);
  const turned = rideOver(FLAT, 4, (second) => ({ ...AHEAD, crouches: second < 0.6, steer: second > 0.75 && second < 1.25 ? 1 : 0 }), setOff([0, RADIUS + 0.5, 0], [0, 0, 1], [0, 0, 12]));
  assert.equal(turned.last.isSwitch, true);
  assert.ok(dot(turned.last.nose, normalize(turned.last.velocity)) > 0.9);
});

test('riding close beside a wall leans the land toward it without climbing away', () => {
  const beside = landWith((_, aside) => (aside > 2.4 ? 30 : 0));
  const { states } = rideOver(beside, 2, () => NO_RIDER_ASK, setOff([0, RADIUS + 0.5, 0], [0, 0, 1], [0, 0, 30]));
  assert.ok(Math.min(...states.map(({ normal }) => normal[0])) < -0.05);
  assert.ok(Math.max(...states.map(risen)) < 4);
});

test('a wood lets it through: it bends round trunks, and where it strikes one it glances off and goes on', () => {
  const trunks = [[30, 0], [30, 2.4], [30, -2.4], [40, 1], [40, -1.2], [70, 0.4]] as const;
  const wood: RideLand = { ...FLAT, isTrunk: (point) => length(point) < RADIUS + 12 && trunks.some(([along, aside]) => Math.hypot(alongOf(point) - along, normalize(point)[0] * RADIUS - aside) < 0.5) };
  for (const speed of [4, 12, 20]) {
    const { states } = rideOver(wood, 6, () => AHEAD, setOff([0, RADIUS + 0.34, 0], [0, 0, 1], [0, 0, speed]));
    assert.ok(Math.min(...states.slice(20).map(speedOf)) > speed * 0.6, `from ${speed} it drops to ${Math.min(...states.slice(20).map(speedOf)).toFixed(1)} m/s`);
    assert.ok(states.every(({ at }) => !wood.isTrunk!(at)));
  }
});

test('a sheer wall met too fast for its ramp sends the rider up it and back, and the ride goes on', () => {
  const sheer = landWith((along) => (along > 60 && along < 140 ? 60 : 0));
  const { states, last } = rideOver(sheer, 10, () => AHEAD, setOff([0, RADIUS + 0.5, 0], [0, 0, 1], [0, 0, 20]));
  assert.ok(Math.max(...states.map(risen)) > 8 && Math.max(...states.map(risen)) < 40, `it rises ${Math.max(...states.map(risen)).toFixed(0)} m`);
  assert.ok(speedOf(last) > 8, `it leaves at ${speedOf(last).toFixed(0)} m/s`);
  states.forEach((state) => assert.ok(risen(state) > 0 && (alongOf(state.at) < 60.5 || risen(state) > 59)));
});

test('a board at rest sets off up any gentle slope, straight or aslant', () => {
  for (const degrees of [1, 5, 12]) {
    for (const aslant of [0, 0.7]) {
      const rises = Math.tan((degrees * Math.PI) / 180);
      const land = { gravity: 9.8, heightAt: (direction: Vec3) => 420 * (1 + Math.max(-0.2, Math.min(0.2, direction[2])) * rises) };
      let state = setOff([0, 420 + HOVER.hangs.still, 0], normalize([aslant, 0, 1]), [0, 0, 0]);
      for (let step = 0; step < 180; step++) state = stepRide(state, { ...NO_RIDER_ASK, throttle: step < 60 ? 0 : 1 }, land, 1 / 60).state;
      assert.ok(length(state.velocity) > 5, `${degrees} degrees, ${aslant}: ${length(state.velocity).toFixed(2)} m/s`);
    }
  }
});
