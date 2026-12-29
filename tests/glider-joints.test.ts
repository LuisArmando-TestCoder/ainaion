import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barInHand } from '../src/engine/body/arm-joints.ts';
import { SIDES, sideSign } from '../src/engine/body/anatomy.ts';
import { add, distanceBetween, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import type { FlyerAsk } from '../src/engine/physics/glider-flight.ts';
import { placedPoint } from '../src/engine/physics/rowboat.ts';
import { barGrip } from '../src/engine/world/glider.ts';
import { flown, mesa, mostForced, outing, type Outing, STEP, withWingsOpen } from './support/glider-outing.ts';

const ALLOWED = 1;

function watched(out: Outing): () => void {
  return () => {
    const { joint, degrees } = mostForced(out);
    assert.ok(degrees < ALLOWED, `${joint} went ${degrees.toFixed(1)} degrees past its range while ${out.gliding.stage()}, staff at ${out.gliding.carried().toFixed(2)}`);
  };
}

function furthestFromBar({ simulation, gliding }: Outing): number {
  const [pose, hands] = [simulation.body(), simulation.hands()];
  return Math.max(...SIDES.map((side) => {
    const { at, radius } = barGrip(sideSign(side), 1);
    const arm = { elbow: pose[`elbow${side}`], wrist: pose[`wrist${side}`], hand: pose[`hand${side}`], fingers: normalize(sub(pose[`hand${side}`], pose[`wrist${side}`])), palm: hands[side].palm };
    return distanceBetween(barInHand(arm, side, radius).at, placedPoint(gliding.placed(), at));
  }));
}

test('no joint leaves its range from the first reach for the staff until the wing is open and shut again', () => {
  const out = outing();
  const look = watched(out);
  out.simulation.turnWings();
  out.until('open', {}, look);
  out.go(0.5, {}, look);
  out.simulation.turnWings();
  out.until('back', {}, look);
  out.go(0.5, {}, look);
});

test('no joint leaves its range while walking and running with the wing open, and both hands stay on the bar', () => {
  const out = withWingsOpen(0.0001, mesa(0));
  const look = watched(out);
  let furthest = 0;
  for (const forward of [1.4, 3.3, 5, 0]) out.go(1.6, { forward, turn: forward > 3 ? 0.6 : 0 }, () => {
    look();
    if (out.gliding.stage() === 'open') furthest = Math.max(furthest, furthestFromBar(out));
  });
  assert.ok(furthest < 0.04, `a hand was ${(furthest * 100).toFixed(1)} cm off the bar`);
});

const FLIGHTS: Readonly<Record<string, readonly FlyerAsk[]>> = {
  gentle: [{ bank: 0, pitch: 0 }],
  winding: [{ bank: 1, pitch: 0 }, { bank: -1, pitch: 1 }, { bank: 1, pitch: -1 }],
  steep: [{ bank: 0, pitch: 1 }, { bank: 0, pitch: -1 }],
};

for (const [name, asks] of Object.entries(FLIGHTS)) {
  test(`no joint leaves its range in a ${name} flight, from the leap to the staff on the back`, () => {
    const out = withWingsOpen(40);
    const look = watched(out);
    out.until('flying', { forward: 3.3 }, look, 8);
    let furthest = 0;
    let spent = 0;
    while (out.gliding.isFlying()) {
      out.go(0.01, { flyer: asks[Math.floor(spent / 1.2) % asks.length]! }, look);
      spent += STEP;
      if (spent > 0.6 && out.gliding.isFlying()) furthest = Math.max(furthest, furthestFromBar(out));
    }
    assert.ok(furthest < 0.04, `a hand was ${(furthest * 100).toFixed(1)} cm off the bar`);
    out.until('back', {}, look, 20);
    out.go(0.5, {}, look);
  });
}

test('no joint leaves its range when the staff goes to the hand and back, standing, walking and running', () => {
  for (const forward of [0, 1.4, 4]) {
    const out = withWingsOpen(0.0001, mesa(0));
    out.simulation.turnWings();
    out.until('back');
    const look = watched(out);
    out.simulation.turnStaff();
    out.until('hand', { forward }, look);
    out.go(1.5, { forward }, look);
    out.simulation.turnStaff();
    out.until('back', { forward }, look);
  }
});

test('changing his mind halfway forces nothing either', () => {
  for (const pause of [0.3, 0.7, 1.1, 1.5, 2, 2.6]) {
    const out = withWingsOpen(0.0001, mesa(0));
    out.simulation.turnWings();
    const look = watched(out);
    out.go(pause, {}, look);
    out.simulation.turnWings();
    out.go(pause / 2, {}, look);
    out.simulation.turnStaff();
    out.go(pause, { forward: 3 }, look);
    out.simulation.turnWings();
    out.until('open', {}, look);
  }
});

test('letting go of the wing in the air forces nothing', () => {
  const out = flown(60);
  const look = watched(out);
  out.go(1.5, {}, look);
  out.simulation.turnWings();
  out.until('back', {}, look, 10);
});

test('wings folded high up let the being fall free, and wings opened in that fall force nothing', () => {
  const out = flown(40);
  const look = watched(out);
  const rise = scale(normalize(out.simulation.walker().position), 700);
  out.simulation.carry({ point: (at) => add(at, rise), direction: (way) => way });
  out.go(1.5, {}, look);
  out.simulation.turnWings();
  assert.ok(out.until('back', {}, look, 10) < 10, 'the staff never comes to the back');
  out.go(1, {}, look);
  assert.ok(out.simulation.falling.isFalling());
  assert.ok(out.simulation.turnWings());
  assert.ok(out.until('flying', {}, look, 8) < 8, 'the wings never open');
  assert.ok(!out.simulation.falling.isFalling());
});
