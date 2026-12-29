/** @central Running water carries whoever swims in it the way it runs, as it carries a boat, and a boat adrift can be boarded by whoever is near. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STILL, steerIntent } from '../src/app/steering.ts';
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createBoating } from '../src/engine/physics/boating.ts';
import { carriedOn } from '../src/engine/physics/drifting.ts';
import { flowingWorld } from '../src/engine/physics/floating.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';

const RADIUS = 4600;
const STEP = 1 / 60;
const UP: Vec3 = [0, 0, 1];
const WAYS: readonly Vec3[] = [[0, 1, 0], [0, -1, 0], normalize([0.4, 1, 0])];

const river = (deep: number, runs: Vec3): Ground => ({ under: () => ({ radius: RADIUS - deep }), sea: RADIUS, flowAt: () => ({ radius: RADIUS, runs }) });

function beside(ground: Ground, along: number) {
  const bow: Vec3 = [0, 1, 0];
  const boating = createBoating([{ up: UP, bow, radius: RADIUS }], flowingWorld(() => ground), []);
  const simulation = createSimulation(ground, normalize([1.6, along, RADIUS]), bow, undefined, boating);
  const wait = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) simulation.step(steerIntent(STILL, bow, simulation.walker()), STEP);
  };
  return { boating, simulation, wait };
}

test('a swimmer goes the way the water runs, at its pace', () => {
  for (const way of WAYS) {
    const { simulation, wait } = beside(river(1.2, scale(way, 0.8)), 6);
    wait(4);
    const from = simulation.walker().position;
    wait(5);
    const { position, drift } = simulation.walker();
    assert.ok(Math.abs(distanceBetween(from, position) - 4) < 0.3 && dot(drift, way) > 0.75);
  }
});

test('whoever stands to the knee in it is not carried, and still water carries nobody', () => {
  for (const ground of [river(0.35, [0, 1, 0]), river(1.2, [0, 0, 0])]) {
    const { simulation, wait } = beside(ground, 6);
    wait(4);
    assert.equal(length(simulation.walker().drift), 0);
  }
});

test('a boat adrift can be boarded from water one swims in and from water one stands in', () => {
  for (const deep of [0.55, 0.75, 1.2]) for (const pace of [0.6, 1]) {
    const { boating, simulation, wait } = beside(river(deep, [0, pace, 0]), 1.5);
    boating.nudge({ position: scale(normalize([0, -2.4, RADIUS]), RADIUS), forward: [0, 1, 0], speed: 1.2 });
    wait(1.5);
    assert.ok(length(boating.boats()[0]!.velocity) > 0.2, 'the boat is not adrift');
    assert.ok(simulation.stepAboard(), 'the boat was out of reach');
    for (let t = 0; t < 14 && simulation.isBoarding(); t += STEP) wait(STEP / 2);
    assert.ok(simulation.isAboard(), `nobody got in at ${deep} m and ${pace} m/s`);
  }
});

test('a drift of nothing leaves a body where it is', () => {
  const body = { position: scale(UP, RADIUS + 1), forward: WAYS[0]!, drift: [0, 0, 0] as Vec3, grounded: false, wading: 0 };
  assert.deepEqual(carriedOn(body, river(2, [0, 1, 0]), 0.3, STEP).position, body.position);
});
