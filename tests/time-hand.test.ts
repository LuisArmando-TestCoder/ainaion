import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayColour, hourLabels, secondsAlong, slidTo } from '../src/app/hour-slider.ts';
import { createLifeTape, LIFE_TAPE } from '../src/app/life-tape.ts';
import { createTimeHand, TIME_HAND } from '../src/app/time-hand.ts';
import { distanceBetween } from '../src/engine/math/vec3.ts';
import { createSimulation, planetGround } from '../src/engine/physics/simulation.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { createPlanetTurn } from '../src/engine/world/planet-turn.ts';
import { DAY_SECONDS, FIRST_HOME, localClock } from '../src/engine/world/sky.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const FRAME = 1 / 60;
const STEP = 1 / 60;

test('the whole track is one day, and the hour never slides off it', () => {
  assert.equal(secondsAlong(800, 800), DAY_SECONDS);
  assert.deepEqual([slidTo(900, 800), slidTo(-900, 800), slidTo(12, 800)], [400, -400, 12]);
  assert.deepEqual(hourLabels(12).map(({ hour }) => hour), [3, 6, 9, 12, 15, 18, 21]);
  assert.notEqual(dayColour(-1), dayColour(1));
});

test('life follows the drag: faster, slower, still and backwards, and goes on when let go', () => {
  const hand = createTimeHand();
  const dragFor = (secondsPerSecond: number): number => {
    for (let frame = 0; frame < 60; frame++) {
      hand.drag(secondsPerSecond * FRAME);
      hand.step(FRAME);
    }
    return hand.pace();
  };
  assert.equal(hand.pace(), 1);
  hand.take(100);
  assert.equal(hand.pace(), 0);
  assert.ok(Math.abs(dragFor(TIME_HAND.ordinaryDrag / 2) - 0.5) < 0.01);
  assert.equal(dragFor(5000), TIME_HAND.fastest);
  assert.equal(dragFor(-5000), -TIME_HAND.fastest);
  assert.equal(dragFor(0), 0);
  hand.letGo();
  assert.deepEqual([hand.pace(), hand.sunSeconds()], [1, null]);
});

test('turning the planet sets the hour both ways and leaves the clock of life alone', () => {
  const turn = createPlanetTurn();
  const hour = (): number => localClock(FIRST_HOME, turn.sunSeconds(100)).hour;
  const before = hour();
  turn.face(100 - DAY_SECONDS / 24, 100);
  assert.ok(Math.abs(((before - hour() + 24) % 24) - 1) < 1e-9);
  assert.ok(Math.abs(turn.lifeSeconds(turn.sunSeconds(100)) - 100) < 1e-9);
});

test('played backwards, he walks back over the very places he came from', () => {
  const simulation = createSimulation(planetGround(buildPlanet(WORLD_SEED)), FIRST_HOME);
  const tape = createLifeTape();
  const passed: { readonly at: readonly number[]; readonly seconds: number }[] = [];
  for (let step = 0; step < 120; step++) {
    tape.record(() => {
      passed.push({ at: simulation.walker().position, seconds: simulation.seconds() });
      return { seconds: simulation.seconds(), restore: simulation.keep() };
    });
    simulation.step({ forward: 1.4, turn: 0 }, STEP);
  }
  assert.equal(passed.length, 120 / LIFE_TAPE.everySteps);
  for (const { at, seconds } of passed.reverse()) {
    tape.back()!.restore();
    assert.ok(distanceBetween(simulation.walker().position, at as [number, number, number]) < 1e-9);
    assert.equal(simulation.seconds(), seconds);
  }
  assert.ok(tape.isEmpty());
  simulation.step({ forward: 1.4, turn: 0 }, STEP);
  assert.ok(simulation.body().head.every(Number.isFinite));
});
