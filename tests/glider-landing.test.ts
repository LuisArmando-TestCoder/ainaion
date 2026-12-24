import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { dot, length, normalize, sub } from '../src/engine/math/vec3.ts';
import type { FlyerAsk } from '../src/engine/physics/glider-flight.ts';
import { flown, furthestJump, mesa, RADIUS, withWingsOpen } from './support/glider-outing.ts';

const ASKS: Readonly<Record<string, FlyerAsk>> = { easy: { bank: 0, pitch: 0 }, turning: { bank: 0.7, pitch: 0 }, slow: { bank: 0, pitch: -1 }, diving: { bank: 0, pitch: 1 } };

for (const height of [12, 25, 60]) {
  for (const [name, flyer] of Object.entries(ASKS)) {
    test(`from ${height} m, ${name}, it lands softly on its feet, runs out, folds the wing and stows it`, () => {
      const out = flown(height);
      out.go(0.3);
      let sink = 0;
      let isUpright = false;
      while (out.gliding.isFlying()) {
        sink = out.gliding.flight()!.sink;
        const { pelvis, chest, ankleL, ankleR } = out.simulation.body();
        const up = normalize(pelvis);
        isUpright = dot(normalize(sub(chest, pelvis)), up) > 0.7 && Math.max(dot(ankleL, up), dot(ankleR, up)) < dot(pelvis, up) - 0.4;
        out.go(0.01, { flyer });
      }
      assert.ok(sink < 2.2, `it came down at ${sink.toFixed(2)} m/s`);
      assert.ok(isUpright, 'the feet were not under it at the touch');
      let jumped = 0;
      let strained = 0;
      const seconds = out.until('back', {}, (moment) => {
        jumped = Math.max(jumped, furthestJump(moment));
        strained = Math.max(strained, worstExcess(moment.after).degrees);
      }, 20);
      assert.ok(seconds > 3 && seconds < 12, `stowed after ${seconds.toFixed(1)} s`);
      assert.ok(jumped < 0.4, `a joint jumped ${jumped.toFixed(2)} m`);
      assert.ok(strained < 34, `a joint was forced by ${strained.toFixed(0)} degrees`);
      const { position, grounded, speed } = out.simulation.walker();
      assert.ok(grounded && Math.abs(speed) < 0.3);
      assert.ok(Math.abs(length(position) - RADIUS) < 0.02);
    });
  }
}

test('letting the wing go in the air ends the flight, and the staff goes back to the back', () => {
  const out = flown(60);
  out.go(1.5);
  assert.ok(out.simulation.turnWings());
  out.go(1.2);
  assert.equal(out.gliding.isFlying(), false);
  assert.equal(out.simulation.walker().grounded, false);
  out.until('back');
  out.go(10);
  assert.ok(out.simulation.walker().grounded);
});

test('it can also leave from a jump on low ground without harm, and can fly again and again', () => {
  const out = withWingsOpen(0.0001, mesa(0));
  for (let time = 0; time < 3; time++) {
    out.go(1, { forward: 3.3 });
    out.go(2);
  }
  assert.ok(out.simulation.walker().grounded);
  const again = flown(25);
  again.until('back', {}, undefined, 40);
  again.simulation.teleport([0, 0, 1]);
  again.simulation.turnWings();
  again.until('open');
  again.go(2);
  assert.equal(again.gliding.stage(), 'open', 'a wing opened by hand stays open');
  again.until('flying', { forward: 3.3 }, undefined, 8);
  assert.ok(again.gliding.isFlying());
});

test('over deep water it comes down, lets the wing go and swims with the staff on the back', () => {
  const sea = RADIUS + 4;
  const out = flown(25, mesa(25, sea));
  out.until('back', {}, undefined, 40);
  out.go(4);
  assert.equal(out.gliding.stage(), 'back');
  assert.ok(out.simulation.walker().swim > 0);
});
