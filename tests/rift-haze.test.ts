import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAR_PLAIN } from '../src/engine/world/index.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';
import { hazeBetween, isHiddenByHaze, RIFT_HAZE } from '../src/engine/world/roots/rift-haze.ts';

const covers = (eye: Spot, there: Spot): number => 1 - Math.exp(-hazeBetween(eye, there));
const EYES: readonly Spot[] = [[0, 5, 10], [-115, 70, 177], [50, 100, 235], [35, -110, 78]];
const TURNS = Array.from({ length: 24 }, (_, turn) => (turn * Math.PI) / 12);

test('in the rift the near roots are clear and the far side is sunken in haze', () => {
  for (const [x, y, z] of EYES) {
    assert.ok(covers([x, y, z], [x, y, z + 12]) < 0.08);
    assert.ok(covers([x, y, z], [x, y, z + 110]) > 0.7);
    assert.ok(covers([x, y, z], [x, y, z + 230]) > 0.96);
  }
});

test('straight up from the rift the sky stays open', () => {
  for (const [x, , z] of EYES) assert.ok(covers([x, 40, z], [x + 20, 400, z]) < 0.1);
});

test('no haze of the rift lies over the plain', () => {
  for (const z of [-300, 0, 400]) assert.equal(hazeBetween([200, FAR_PLAIN + 2, z], [-200, FAR_PLAIN + 1, z + 60]), 0);
});

test('stone is left out only where the haze covers every part of it', () => {
  const radius = 14;
  const unseen = 1 - Math.exp(-RIFT_HAZE.hidesFrom / (1 - RIFT_HAZE.uneven));
  let hidden = 0;
  for (const eye of EYES) for (const turn of TURNS) for (const metres of [90, 170, 260, 420]) for (const up of [-120, -40, 40, 110, 165]) {
    const centre: Spot = [eye[0] + metres * Math.cos(turn), up, eye[2] + metres * Math.sin(turn)];
    if (!isHiddenByHaze(eye, centre, radius)) continue;
    hidden += 1;
    for (const around of TURNS) for (const lift of [-1, -0.6, 0, 0.6, 1]) {
      const wide = radius * Math.sqrt(1 - lift * lift);
      const part: Spot = [centre[0] + wide * Math.cos(around), centre[1] + radius * lift, centre[2] + wide * Math.sin(around)];
      assert.ok(covers(eye, part) >= unseen - 1e-9, `${centre.join()} shows from ${eye.join()}`);
    }
  }
  assert.ok(hidden > 300);
});
