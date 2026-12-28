/** @central What the ground hides of the rift is left out of the picture. These tests hold that the ground is truly solid where that is reckoned from, that every sight at what is left out meets stone first, and that much is left out from the salt and nothing from inside the rift. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { groundHidesFrom, isInDoline, RIFT_GROUND } from '../src/engine/world/roots/out-of-sight.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';
import { ROOT_STONE, shapeRoots } from '../src/engine/world/roots/root-shape.ts';

const { stone } = shapeRoots();
const { min, max } = ROOT_STONE.bounds;
const BY_THE_SALT: Spot = [411, 170, 432];

test('far from the middle the ground is stone from end to end at the depth it is trusted', () => {
  for (const side of [-1, 1]) {
    for (let across = RIFT_GROUND.wide; across < max[0]; across += 4) {
      for (let z = min[2] + 4; z < max[2]; z += 4) if (!isInDoline([side * across, 0, z], 0)) assert.ok(stone(side * across, RIFT_GROUND.solidUnder, z) > 0, `open at ${side * across}, ${z}`);
    }
  }
});

test('every sight at what is left out ends in stone', () => {
  const dice = createRng(3);
  const between = (from: number, to: number): number => from + (to - from) * dice();
  let hidden = 0;
  for (let tries = 0; tries < 4000; tries++) {
    const eye: Spot = [between(305, 500) * (dice() < 0.5 ? -1 : 1), between(169, 260), between(-400, 700)];
    const centre: Spot = [between(-250, 250), between(-160, 165), between(-400, 700)];
    if (!groundHidesFrom(eye, undefined)(centre, 12)) continue;
    hidden++;
    const [x, y, z] = centre.map((middle) => middle + between(-6.9, 6.9)) as unknown as Spot;
    const isMet = Array.from({ length: 600 }, (_, step) => step / 600).some((share) => stone(eye[0] + (x - eye[0]) * share, eye[1] + (y - eye[1]) * share, eye[2] + (z - eye[2]) * share) > 0);
    assert.ok(isMet, `${eye} sees ${centre}`);
  }
  assert.ok(hidden > 400, `${hidden} hidden`);
});

test('the depths are left out from the salt, the rim and the rift itself are not', () => {
  assert.equal(groundHidesFrom(BY_THE_SALT)([0, 0, 432], 21), true);
  assert.equal(groundHidesFrom(BY_THE_SALT)([200, 165, 432], 21), false);
  assert.equal(groundHidesFrom([0, 60, 100])([0, -80, 300], 21), false);
  assert.equal(groundHidesFrom([411, 40, 100])([0, -80, 300], 21), false);
});

test('an eye under the film is shown nothing that lies below it', () => {
  assert.equal(groundHidesFrom([411, 164, 432], 167)([200, 140, 432], 21), true);
  assert.equal(groundHidesFrom([411, 164, 432], 167)([200, 160, 432], 21), false);
});
