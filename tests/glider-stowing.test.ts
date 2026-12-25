import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, normalize, sub } from '../src/engine/math/vec3.ts';
import { staffInOwnSight } from '../src/app/glider-play.ts';
import type { GliderStage } from '../src/engine/physics/gliding.ts';
import { GLIDER, GLIDER_ROW, GLIDER_ROW_FLOATS } from '../src/engine/world/glider.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { closestToStaff, furthestJump, type Outing, RADIUS, TRUNK_SKIN, withWingsOpen } from './support/glider-outing.ts';

function stowed(): Outing {
  const out = withWingsOpen();
  out.simulation.turnWings();
  out.until('back');
  return out;
}

const gapOf = ({ gliding, simulation }: Outing): number => {
  const { from, to, radius } = gliding.rods()[0]!;
  return closestToStaff(simulation.body(), TRUNK_SKIN, from, to) - radius;
};

test('folding and stowing are unfolding and drawing run backwards, without a jump', () => {
  const out = withWingsOpen();
  out.simulation.turnWings();
  let [last, jumped] = [2, 0];
  const seconds = out.until('back', {}, (moment) => {
    assert.ok(out.gliding.carried() <= last);
    last = out.gliding.carried();
    jumped = Math.max(jumped, furthestJump(moment));
  });
  assert.ok(seconds > 2 && seconds < 5, `it took ${seconds.toFixed(1)} s`);
  assert.ok(jumped < 0.27, `a joint jumped ${jumped.toFixed(3)} m in one step`);
  assert.equal(out.gliding.pack(new Float32Array(12))[GLIDER_ROW.spread], 0);
});

test('on the back it lies aslant behind the chest, head over the right shoulder, close and never inside the skin', () => {
  const out = stowed();
  const { from, to } = out.gliding.rods()[0]!;
  const chest = frameOf(out.simulation.body(), 'chest');
  const along = normalize(sub(to, from));
  assert.ok(dot(along, chest.up) > 0.6 && dot(along, chest.right) > 0.4);
  assert.ok(dot(sub(out.gliding.placed().at, out.simulation.body().chest), chest.forward) < -0.1);
  const gap = gapOf(out);
  assert.ok(gap > -0.012 && gap < 0.06, `it stands ${gap.toFixed(3)} m off the back`);
});

test('it rides along on the back while walking, running and jumping, and leaves the arms free', () => {
  const out = stowed();
  let [least, most] = [Infinity, -Infinity];
  let frame = 0;
  for (const forward of [1.4, 3.3]) {
    out.simulation.teleport([0, 0.3, 1]);
    out.go(1.5, { forward }, () => {
      if (frame++ % 9 !== 0) return;
      const gap = gapOf(out);
      [least, most] = [Math.min(least, gap), Math.max(most, gap)];
    });
  }
  assert.ok(least > -0.02 && most < 0.08, `the gap runs from ${least.toFixed(3)} to ${most.toFixed(3)} m`);
  assert.equal(out.gliding.stage(), 'back');
});

test('the staff goes to the hand and back again, standing just clear of the ground', () => {
  const out = stowed();
  assert.ok(out.simulation.turnStaff());
  out.until('hand');
  const { from, to } = out.gliding.rods()[0]!;
  assert.ok(Math.hypot(...from) - (RADIUS + 40) > 0);
  assert.ok(Math.abs(distanceBetween(from, to) - (GLIDER.head - GLIDER.tail)) < 1e-6);
  assert.ok(out.simulation.turnStaff());
  assert.ok(out.until('back') < 3);
});

test('being set down elsewhere keeps the staff, shut and on the back', () => {
  const out = withWingsOpen();
  out.simulation.teleport([0, 1, 0]);
  out.go(0.1);
  assert.equal(out.gliding.stage(), 'back');
  assert.ok(distanceBetween(out.gliding.placed().at, out.simulation.body().chest) < 0.5);
});

test('the staff on the back leaves the being\'s own sight with its body, and is seen again as the hand draws it', () => {
  const row = new Float32Array(GLIDER_ROW_FLOATS).fill(1);
  const seen = (stage: GliderStage, carried: number, ownBodyShown: number): number => staffInOwnSight(row, { stage: () => stage, carried: () => carried }, ownBodyShown)[GLIDER_ROW.shown]!;
  assert.equal(seen('back', 0, 0), 0);
  assert.equal(seen('back', 0, 1), 1);
  assert.equal(seen('hand', 1, 0), 1);
  assert.equal(seen('flying', 2, 0), 1);
  assert.equal(seen('waiting', 0, 0), 1, 'the staff that still stands on the canyon is nobody\'s body');
  assert.equal(seen('taking', 0, 0), 1);
  assert.equal(row[GLIDER_ROW.shown], 1, 'the row that is packed for everyone was changed');
});
