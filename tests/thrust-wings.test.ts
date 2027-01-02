/** @central Holds the thrust to the board as it is really ridden: whoever turns to the right has the lower wing on the right, and the boards of other people throw the ground as well, all of them together no more than one rider's share. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, dot, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createBoarding } from '../src/engine/physics/boarding.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { THRUST } from '../src/engine/physics/thrust.ts';
import type { Ground } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const LAND: Ground = { under: () => ({ radius: 400 }), mixAt: () => ({ sand: 1 }) };
const none = undefined;

function riding() {
  const boarding = createBoarding();
  const simulation = createSimulation(LAND, [0, 1, 0], none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, boarding);
  boarding.give();
  assert.ok(boarding.mount(simulation.walker(), simulation.body()));
  const ride = (seconds: number, steer: number, each: () => void = () => {}): void => {
    for (let step = 0; step < seconds * 60; step++) {
      each();
      simulation.step({ rider: { steer, throttle: 1, surges: true, crouches: false, slides: false } } as unknown as Parameters<typeof simulation.step>[0], STEP);
    }
  };
  return { boarding, simulation, ride };
}

test('whoever turns to the right has the lower wing on the right, and the other way round', () => {
  for (const steer of [0.5, -0.5]) {
    const { boarding, simulation, ride } = riding();
    ride(4, 0);
    const before = boarding.now()!.velocity;
    ride(1, steer);
    const goesRight = dot(boarding.now()!.velocity, cross(before, normalize(simulation.walker().position))) > 0;
    const { left, right } = simulation.strikes().at(-1)!.wings;
    assert.equal(right < left, goesRight, `steer ${steer}: left ${left.toFixed(2)}, right ${right.toFixed(2)}`);
  }
});

test('the boards of a crowd strike too, the nearest few, and share what one rider may throw', () => {
  const { boarding, simulation, ride } = riding();
  const beside = (metres: number): Vec3 => add(boarding.placed().at, scale(cross(simulation.walker().forward, normalize(simulation.walker().position)), metres));
  ride(3, 0, () => simulation.besideOthers([3, -4, 6, -7, 9, 300].map((metres, seat) => ({ seat, at: beside(metres), turn: boarding.placed().turn }))));
  const now = simulation.strikes().filter(({ since }) => since > simulation.seconds() - THRUST.beat * 0.9);
  const others = now.filter(({ source }) => source.startsWith('board '));
  assert.equal(others.length, THRUST.crowd.nearest);
  assert.ok(others.every(({ force }) => force > 0.1));
  assert.ok(Math.abs(others.reduce((sum, { share }) => sum + share, 0) - THRUST.crowd.shares) < 1e-9);
  assert.equal(simulation.strikes().findLast(({ source }) => !source.startsWith('board '))!.share, 1);
});

test('two riders equally far away do not take the turn from each other', () => {
  const { boarding, simulation, ride } = riding();
  const wavers = [3, -3, 6, -6];
  let step = 0;
  ride(3, 0, () => {
    const { at, turn } = boarding.placed();
    const right = cross(simulation.walker().forward, normalize(at));
    step += 1;
    simulation.besideOthers(wavers.map((metres, seat) => ({ seat, turn, at: add(at, scale(right, metres + 0.2 * Math.sin(step / 5 + seat))) })));
  });
  assert.equal(new Set(simulation.strikes().map(({ source }) => source)).size, 1 + THRUST.crowd.nearest);
});
