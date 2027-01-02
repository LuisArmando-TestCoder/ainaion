import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOncePicture } from '../src/engine/clock/once-a-picture.ts';
import { MAX_STEPS_PER_FRAME, STEP_SECONDS } from '../src/engine/clock/fixed-step.ts';
import { MEDUSA_FLOCKS, createMedusaShoal } from '../src/engine/world/medusa-shoal.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

test('what is paced takes all the steps of a slow picture as one, and loses no time', () => {
  const picture = createOncePicture();
  const passed: number[] = [];
  const step = picture.paced((seconds) => passed.push(seconds));
  for (const steps of [1, 2, 0, 4, 1]) for (let at = 0; at < steps; at++) {
    picture.turn(at === steps - 1);
    step(STEP_SECONDS);
  }
  assert.deepEqual(passed.map((seconds) => Math.round(seconds / STEP_SECONDS)), [1, 2, 4, 1]);
});

test('a shoal that took several steps as one glides as evenly as one that took them singly', () => {
  const viewer: Vec3 = [0, PLANET.radius + 2, 0];
  const shoal = createMedusaShoal(MEDUSA_FLOCKS, { skyline: () => PLANET.radius, closed: [] }, viewer, 100);
  let now = 100;
  const shownAfter = (steps: number, blend: number): Vec3 => {
    now += steps * STEP_SECONDS;
    shoal.step(viewer, now);
    return shoal.poses(blend)[0]!.at;
  };
  for (let settling = 0; settling < 30; settling++) shownAfter(1, 1);
  let last = shownAfter(1, 1);
  const paces = Array.from({ length: 24 }, (_, picture) => {
    const steps = (picture % MAX_STEPS_PER_FRAME) + 1;
    const at = shownAfter(steps, 1);
    const pace = distanceBetween(last, at) / steps;
    last = at;
    assert.ok(distanceBetween(shoal.poses(0)[0]!.at, at) < pace * 1.3 + 1e-9, 'a blend reaches back over one step alone');
    return pace;
  });
  assert.ok(Math.max(...paces) < Math.min(...paces) * 2, `${Math.min(...paces)} to ${Math.max(...paces)}`);
});
