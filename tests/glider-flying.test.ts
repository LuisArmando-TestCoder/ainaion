import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { cross, distanceBetween, dot, length, normalize, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { dragAt, FLIGHT, type FlightState, type FlyerAsk, groundCushion, launched, liftAt, readingOf, STALL_SPEED, stepFlight, wingAxes } from '../src/engine/physics/glider-flight.ts';
import { GRAVITY } from '../src/engine/physics/walker.ts';
import { flown, RADIUS, STEP } from './support/glider-outing.ts';

const CALM: Vec3 = [0, 0, 0];
const HIGH = 400;

function soaring(ask: FlyerAsk, seconds: number, start: FlightState = launched([0, 0, RADIUS + HIGH], [0, 8, 0], [0, 1, -0.05]), step = STEP, wind: Vec3 = CALM): FlightState {
  let state = start;
  for (let t = 0; t < seconds; t += step) state = stepFlight(state, ask, { wind, feetAbove: HIGH, prone: 1, spread: 1 }, step);
  return state;
}

const energyOf = ({ at, velocity }: FlightState): number => FLIGHT.mass * (GRAVITY * length(at) + dot(velocity, velocity) / 2);

test('lift grows with the angle until the wing stalls, and drag is least near small angles', () => {
  const angles = [0, 4, 8, 12, 16].map((degrees) => (degrees * Math.PI) / 180);
  angles.slice(1).forEach((angle, index) => assert.ok(liftAt(angle) > liftAt(angles[index]!)));
  assert.ok(liftAt(FLIGHT.stalledBy) < liftAt(FLIGHT.stallsAt));
  assert.ok(dragAt(0.05, 1) < dragAt(0.25, 1) && dragAt(0.05, 1) < dragAt(0.05, 0));
  assert.ok(groundCushion(1) < groundCushion(20));
});

test('hands off, it settles into a steady glide that carries its weight', () => {
  const settled = soaring({ bank: 0, pitch: 0 }, 25);
  const { airspeed, sink, load } = readingOf(settled, CALM);
  assert.ok(airspeed > STALL_SPEED * 1.1 && airspeed < 12, `it flies at ${airspeed.toFixed(1)} m/s`);
  assert.ok(sink > 0.4 && sink < 1.8, `it sinks ${sink.toFixed(2)} m/s`);
  assert.ok(Math.abs(load - 1) < 0.1);
  assert.ok(airspeed / sink > 5 && airspeed / sink < 14);
});

test('diving gains speed and pulling up spends it, and the air never gives energy', () => {
  const easy = soaring({ bank: 0, pitch: 0 }, 20);
  const dived = soaring({ bank: 0, pitch: 1 }, 4, easy);
  const pulled = soaring({ bank: 0, pitch: -1 }, 2, dived);
  assert.ok(length(dived.velocity) > length(easy.velocity) + 2);
  assert.ok(length(pulled.velocity) < length(dived.velocity));
  assert.ok(-readingOf(pulled, CALM).sink > -readingOf(dived, CALM).sink);
  let state = easy;
  for (const pitch of [1, -1, 1, -1]) {
    for (let t = 0; t < 1.5; t += STEP) {
      const before = energyOf(state);
      state = soaring({ bank: 0, pitch }, STEP / 2, state);
      assert.ok(energyOf(state) <= before + 0.5);
    }
  }
});

test('too slow it drops until it flies again', () => {
  const start = launched([0, 0, RADIUS + HIGH], [0, 1, 0], [0, 1, 0]);
  assert.ok(readingOf(soaring({ bank: 0, pitch: 0 }, 0.6, start), CALM).sink > 2);
  const later = readingOf(soaring({ bank: 0, pitch: 0 }, 15, start), CALM);
  assert.ok(later.airspeed > STALL_SPEED && !later.isStalled);
});

test('banking right turns right, left turns left, and the same amount', () => {
  const headingOf = (bank: number): number => {
    const { nose, at } = soaring({ bank, pitch: 0 }, 3);
    const up = normalize(at);
    const level = tangentPart(nose, up);
    return Math.atan2(dot(level, cross([0, 1, 0], [0, 0, 1])), level[1]);
  };
  assert.ok(headingOf(1) > 0.6);
  assert.ok(Math.abs(headingOf(1) + headingOf(-1)) < 1e-6);
  assert.ok(Math.abs(headingOf(0)) < 1e-6);
  const turning = soaring({ bank: 1, pitch: 0 }, 6);
  assert.ok(dot(wingAxes(turning).right, normalize(turning.at)) < -0.4);
});

test('wind carries it along, and the flight hardly depends on the frame rate', () => {
  const still = soaring({ bank: 0.4, pitch: 0 }, 8);
  const blown = soaring({ bank: 0.4, pitch: 0 }, 8, undefined, STEP, [3, 0, 0]);
  assert.ok(blown.at[0] > still.at[0] + 5);
  const fine = soaring({ bank: 0.4, pitch: 0 }, 8, undefined, STEP / 4);
  assert.ok(distanceBetween(still.at, fine.at) < 5, `${distanceBetween(still.at, fine.at).toFixed(1)} m apart`);
});

test('running off the edge becomes flight, and the being lies along the wing with both hands on the bar', () => {
  const out = flown(60);
  assert.ok(out.simulation.gliding.isFlying());
  out.go(3);
  const { pelvis, chest, wristL, wristR, ankleL } = out.simulation.body();
  const up = normalize(pelvis);
  const { nose } = out.gliding.flight()!;
  assert.ok(Math.abs(dot(normalize(sub(chest, pelvis)), up)) < 0.6, 'the trunk is not level');
  assert.ok(dot(sub(chest, ankleL), nose) > 0.9, 'the legs do not trail behind');
  const across = distanceBetween(wristL, wristR);
  assert.ok(across > 0.2 && across < 0.9);
  assert.ok(worstExcess(out.simulation.body()).degrees < 16);
});

test('the run that ends in a leap is not taken for a dive until forward is let go', () => {
  const [held, loose] = [flown(60), flown(60)];
  held.go(2, { flyer: { bank: 0, pitch: 1 } });
  loose.go(2);
  assert.ok(distanceBetween(held.simulation.walker().position, loose.simulation.walker().position) < 0.5);
  held.go(0.1);
  held.go(1.5, { flyer: { bank: 0, pitch: 1 } });
  loose.go(1.6);
  assert.ok(length(held.simulation.walker().position) < length(loose.simulation.walker().position) - 1);
});
