/** @central Holds what happens to a body that something heavy knocks over: it goes limp without gaining speed, lies still, gets up on any ground and walks on, and a light or slow touch leaves it standing. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTACT_RADIUS, JOINTS } from '../src/engine/body/anatomy.ts';
import { add, cross, distanceBetween, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { blowOf, heavyOf } from '../src/engine/physics/heavy-things.ts';
import { turnToBasis } from '../src/engine/math/quaternion.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { EAST, NORTH, ORIGIN, shapedTerrain } from './support/terrains.ts';

const STEP = 1 / 60;
const STILL = { forward: 0, turn: 0 };
const UP = normalize(ORIGIN);
const GROUNDS: Readonly<Record<string, Ground>> = {
  flat: shapedTerrain(() => 0),
  slope: shapedTerrain(({ east }) => -0.35 * east),
  rough: shapedTerrain(({ east, north }) => 0.12 * Math.sin(east * 3) * Math.cos(north * 2.3)),
};
const WAYS: Readonly<Record<string, Vec3>> = { forward: EAST, backward: scale(EAST, -1), aside: NORTH, down: scale(UP, -1) };
const CASES = Object.entries(GROUNDS).flatMap(([ground, land]) => Object.entries(WAYS).map(([way, toward]) => ({ name: `${way} on ${ground}`, land, toward })));

function standingOn(land: Ground): Simulation {
  const simulation = createSimulation(land, ORIGIN, EAST);
  for (let t = 0; t < 0.5; t += STEP) simulation.step(STILL, STEP);
  return simulation;
}

function struck(land: Ground, toward: Vec3): Simulation {
  const simulation = standingOn(land);
  simulation.sprawling.strike({ at: sub(simulation.body().chest, scale(toward, 0.15)), way: toward, speed: 6, kilograms: 300 });
  simulation.step(STILL, STEP);
  return simulation;
}

function whileSprawling(simulation: Simulation, each: (stage: 'limp' | 'rising') => void): number {
  let seconds = 0;
  for (; simulation.sprawling.isSprawling() && seconds < 12; seconds += STEP) {
    simulation.step(STILL, STEP);
    const now = simulation.sprawling.now();
    if (now) each(now.stage);
  }
  return seconds;
}

test('he is up again soon on any ground', () => {
  CASES.forEach(({ name, land, toward }) => {
    const simulation = struck(land, toward);
    assert.ok(simulation.sprawling.isSprawling(), `${name}: he stood`);
    assert.ok(whileSprawling(simulation, () => undefined) < 4.5, `${name}: he lay too long`);
    for (let t = 0; t < 0.6; t += STEP) simulation.step(STILL, STEP);
    const { head, pelvis } = simulation.body();
    assert.ok(length(head) - length(pelvis) > 0.5 && simulation.walker().grounded, `${name}: he does not stand`);
  });
});

test('a limp body gains no speed from its own joints', () => {
  CASES.forEach(({ name, land, toward }) => {
    const simulation = struck(land, toward);
    let before = simulation.body().pelvis;
    whileSprawling(simulation, (stage) => {
      const { pelvis } = simulation.body();
      if (stage === 'limp') assert.ok(distanceBetween(pelvis, before) / STEP < 11, `${name}: thrown at ${distanceBetween(pelvis, before) / STEP}`);
      before = pelvis;
    });
  });
});

test('no limb jumps while he gets up, and none goes into the ground', () => {
  CASES.forEach(({ name, land, toward }) => {
    const simulation = struck(land, toward);
    let before = simulation.body();
    whileSprawling(simulation, (stage) => {
      const body = simulation.body();
      if (stage === 'rising') JOINTS.forEach((joint) => {
        const sunk = land.under(normalize(body[joint])).radius + CONTACT_RADIUS[joint] - length(body[joint]);
        assert.ok(distanceBetween(body[joint], before[joint]) / STEP < 13, `${name}: ${joint} jumped`);
        assert.ok(sunk < 0.1, `${name}: ${joint} sank ${sunk}`);
      });
      before = body;
    });
  });
});

interface Met {
  readonly from: Vec3;
  readonly velocity: Vec3;
  readonly half: Vec3;
  readonly kilograms: number;
  readonly falls: boolean;
}

function meets({ from, velocity, half, kilograms, falls }: Met): { readonly simulation: Simulation; readonly wasKnockedOver: boolean; readonly astray: number } {
  const simulation = standingOn(GROUNDS.flat!);
  const home = simulation.walker().position;
  const turn = turnToBasis(cross(UP, EAST), UP, EAST);
  let [at, moves, wasKnockedOver] = [add(home, from), velocity, false];
  simulation.sprawling.meet(() => [heavyOf({ at, turn, velocity: moves, spin: [0, 0, 0] }, half, kilograms)]);
  for (let t = 0; t < 6; t += STEP) {
    if (falls) moves = add(moves, scale(UP, -9.8 * STEP));
    at = add(at, scale(moves, STEP));
    if (falls && length(at) < length(home) + half[1]) [at, moves] = [scale(normalize(at), length(home) + half[1]), [0, 0, 0]];
    simulation.step(STILL, STEP);
    wasKnockedOver ||= simulation.sprawling.isSprawling();
  }
  return { simulation, wasKnockedOver, astray: distanceBetween(simulation.walker().position, home) };
}

test('what falls on him puts him down beside it', () => {
  const { simulation, wasKnockedOver, astray } = meets({ from: scale(UP, 8), velocity: [0, 0, 0], half: [0.7, 0.35, 2.2], kilograms: 320, falls: true });
  assert.ok(wasKnockedOver && !simulation.sprawling.isSprawling());
  assert.ok(astray < 4, `he was thrown ${astray} metres`);
});

test('a slow log and a light board leave him standing', () => {
  assert.ok(!meets({ from: add(scale(EAST, -2), scale(UP, 0.5)), velocity: scale(EAST, 0.6), half: [2, 0.45, 0.45], kilograms: 500, falls: false }).wasKnockedOver);
  assert.ok(!meets({ from: scale(UP, 5), velocity: [0, 0, 0], half: [0.3, 0.05, 0.3], kilograms: 1, falls: true }).wasKnockedOver);
});

test('a limp body stays within its joints', () => {
  CASES.forEach(({ name, land, toward }) => {
    const simulation = struck(land, toward);
    whileSprawling(simulation, (stage) => {
      const { degrees, limit } = worstExcess(simulation.body());
      if (stage === 'limp') assert.ok(degrees < 60, `${name}: ${limit.pivot} went ${degrees} degrees too far`);
    });
  });
});

test('a board that is met at its end is felt less', () => {
  const simulation = standingOn(GROUNDS.flat!);
  const body = simulation.body();
  const felt = [0, 1].map((aside) => {
    const board = heavyOf({ at: add(body.head, add(scale(NORTH, aside), scale(UP, 0.12))), turn: turnToBasis(NORTH, UP, cross(NORTH, UP)), velocity: scale(UP, -20), spin: [0, 0, 0] }, [1.1, 0.025, 0.14], 19);
    return blowOf(body, [0, 0, 0], [board], STEP)?.gives ?? 0;
  });
  assert.ok(felt[1]! < felt[0]! * 0.6, `they give ${felt.join(' and ')}`);
});
