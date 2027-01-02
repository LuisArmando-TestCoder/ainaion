/** @central In first person nobody sees the inside of anything: over a whole climb up a wall, under a roof and round its lip, with the face at a wall, and under a roof lower than the being is tall, the eye and the near side of its picture stay in open air, and the eye never leaps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOwnEyes } from '../src/app/own-eyes.ts';
import { POINT_OF_VIEW } from '../src/app/point-of-view.ts';
import { distanceBetween, length, normalize, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, type Ground, NO_CLIMB_ASK } from '../src/engine/physics/index.ts';
import { PLANET } from '../src/engine/world/index.ts';
import { standingPose, STEP, throughItsEyes } from './support/through-its-eyes.ts';

const EAST: Vec3 = [1, 0, 0];
const LEAPS_LESS_THAN = 0.06;
const DUCKS_LESS_THAN = 0.15;
const highOf = (point: Vec3): number => length(point) - PLANET.radius;

test('a climb up a wall, along a roof and round its lip never shows the inside of the stone', () => {
  const isSolid = (point: Vec3): boolean => highOf(point) < 0 || (point[0] > 4 && highOf(point) < 8) || (point[0] > -3 && highOf(point) > 5 && highOf(point) < 8);
  const ground: Ground = { under: ([east]) => ({ radius: PLANET.radius + (east * PLANET.radius > 4 ? 8 : 0) }), isSolid };
  const simulation = createSimulation(ground, normalize([3.4, PLANET.radius, 0]), EAST);
  const { look, seen } = throughItsEyes(simulation);
  const pass = (seconds: number, forward: number, jump: boolean, ahead: number): void => {
    for (let step = 0; step < seconds / STEP; step++) {
      simulation.step({ forward, turn: 0, jump, climber: { ...NO_CLIMB_ASK, leaps: jump, ahead, view: EAST } }, STEP);
      look();
    }
  };
  pass(1, 0, false, 0);
  for (let tries = 0; tries < 60 && !simulation.climbing.isClimbing(); tries++) pass(STEP, 1.7, true, 0);
  assert.ok(simulation.climbing.isClimbing());
  pass(24, 0, false, 1);
  assert.ok(seen.wouldHaveBeenInside > 100, 'the climb never came under the roof');
  assert.ok(seen.leapt < LEAPS_LESS_THAN, `the eye leapt ${(seen.leapt * 100).toFixed(1)} cm`);
  assert.ok(seen.farthest < 1, `the eye was ${seen.farthest.toFixed(2)} m from the head`);
});

function walksInto(isSolid: (point: Vec3) => boolean): ReturnType<typeof throughItsEyes>['seen'] {
  const simulation = createSimulation({ under: () => ({ radius: PLANET.radius }), isSolid }, [0, 1, 0], EAST);
  const { look, seen } = throughItsEyes(simulation);
  for (let step = 0; step < 4 / STEP; step++) {
    simulation.step({ forward: 1, turn: 0 }, STEP);
    look();
  }
  return seen;
}

test('a face at a wall keeps the picture out of it', () => {
  const { leapt } = walksInto((point) => highOf(point) < 0 || point[0] > 1);
  assert.ok(leapt < LEAPS_LESS_THAN, `the eye leapt ${(leapt * 100).toFixed(1)} cm`);
});

test('the eye ducks under a roof lower than itself, quickly but not at once', () => {
  const { leapt, wouldHaveBeenInside } = walksInto((point) => highOf(point) < 0 || highOf(point) > (point[0] > 0.5 ? 1.5 : 4));
  assert.ok(wouldHaveBeenInside > 100);
  assert.ok(leapt < DUCKS_LESS_THAN, `the eye leapt ${(leapt * 100).toFixed(1)} cm`);
});

test('in open air the eye stays exactly at the being\'s eyes', () => {
  const simulation = createSimulation({ under: () => ({ radius: PLANET.radius }) }, [0, 1, 0], EAST);
  const pose = standingPose(simulation.walker());
  const shown = createOwnEyes().view(pose, { share: 1, feet: simulation.walker().position, body: simulation.body(), clings: false, ground: simulation.ground }, STEP);
  assert.ok(distanceBetween(shown.eye, pose.eye) < 1e-9 && distanceBetween(shown.target, pose.target) < 1e-9);
  assert.ok(highOf(shown.eye) < POINT_OF_VIEW.eyeHeight + 0.01);
});
