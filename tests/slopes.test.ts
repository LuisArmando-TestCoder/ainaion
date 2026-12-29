import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BodyPose } from '../src/engine/body/anatomy.ts';
import { dot, normalize, scale, sub, add, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { paceOnSlope, upOf, type Ground } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const RADIUS = 100;
const START: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const DEGREE = Math.PI / 180;
const SETTLE_STEPS = 240;
const MEASURED_STEPS = 240;
const SLOPES = [-30, -20, -10, 0, 10, 20, 30] as const;
const MOST_ARCHED_BACK = 6;
const SLOWEST_CLIMB_CADENCE = 0.7;
const LARGEST_LEAN_STEP = 0.8;
const BALANCE_MARGIN = 0.12;

const grade = (degrees: number): number => Math.tan(degrees * DEGREE);
const eastward = (degrees: number): Ground => ({ under: (direction) => ({ radius: RADIUS + grade(degrees) * RADIUS * direction[0] }) });
const northward = (degrees: number): Ground => ({ under: (direction) => ({ radius: RADIUS + grade(degrees) * RADIUS * direction[1] }) });
const ridge = (degrees: number, crest: number): Ground => ({ under: (direction) => ({ radius: RADIUS - grade(degrees) * Math.abs(RADIUS * direction[0] - crest) }) });

function trunkPitch(simulation: Simulation): number {
  const walker = simulation.walker();
  const trunk = normalize(sub(simulation.body().chest, simulation.body().pelvis));
  return Math.atan2(dot(trunk, walker.forward), dot(trunk, upOf(walker))) / DEGREE;
}

interface Walk {
  readonly pitch: number;
  readonly speed: number;
  readonly cadence: number;
}

function steadyWalk(ground: Ground, forward: number): Walk {
  const simulation = createSimulation(ground, START, EAST);
  let pitch = 0;
  let cycles = 0;
  for (let i = 0; i < SETTLE_STEPS + MEASURED_STEPS; i++) {
    const before = simulation.walker().phase;
    simulation.step({ forward, turn: 0 }, STEP);
    if (i < SETTLE_STEPS) continue;
    pitch += trunkPitch(simulation) / MEASURED_STEPS;
    const advanced = Math.abs(simulation.walker().phase - before);
    cycles += Math.min(advanced, 1 - advanced);
  }
  return { pitch, speed: Math.abs(simulation.walker().speed), cadence: cycles / (MEASURED_STEPS * STEP) };
}

test('the trunk leans further forward the steeper the climb, and on a descent it stays over the feet instead of arching back', () => {
  const pitches = SLOPES.map((degrees) => steadyWalk(eastward(degrees), 1).pitch);
  const level = pitches[SLOPES.indexOf(0)]!;
  SLOPES.forEach((degrees, index) => {
    const pitch = pitches[index]!;
    if (degrees > 0) assert.ok(pitch > pitches[index - 1]! + 1, `lean at ${degrees} degrees is ${pitch.toFixed(1)}, at ${SLOPES[index - 1]} degrees ${pitches[index - 1]!.toFixed(1)}`);
    else assert.ok(pitch > level - MOST_ARCHED_BACK && pitch < level + 1, `lean at ${degrees} degrees is ${pitch.toFixed(1)}, on the level ${level.toFixed(1)}`);
  });
});

test('walking backward up a hill leans toward the hill, never away from it', () => {
  const level = steadyWalk(eastward(0), -1).pitch;
  const backingUp = steadyWalk(eastward(-15), -1).pitch;
  const backingDown = steadyWalk(eastward(15), -1).pitch;
  assert.ok(backingUp < level - 2, `backing up a hill pitched ${backingUp.toFixed(1)} against ${level.toFixed(1)} on the level`);
  assert.ok(backingDown > level + 2, `backing down a hill pitched ${backingDown.toFixed(1)} against ${level.toFixed(1)} on the level`);
});

test('across a slope the chest leans toward the hill', () => {
  [15, -15].forEach((degrees) => {
    const simulation = createSimulation(northward(degrees), START, EAST);
    let towardHill = 0;
    for (let i = 0; i < SETTLE_STEPS + MEASURED_STEPS; i++) {
      simulation.step({ forward: 1, turn: 0 }, STEP);
      if (i >= SETTLE_STEPS) towardHill += dot(sub(simulation.body().chest, simulation.body().pelvis), [0, Math.sign(degrees), 0]) / MEASURED_STEPS;
    }
    assert.ok(towardHill > 0.01, `the chest sat ${towardHill.toFixed(3)} m toward the hill`);
  });
});

test('pace changes smoothly with the grade instead of snapping', () => {
  assert.equal(paceOnSlope(0), 1);
  const grades = Array.from({ length: 201 }, (_, index) => -1 + index / 100);
  grades.slice(1).forEach((next, index) => assert.ok(Math.abs(paceOnSlope(next) - paceOnSlope(grades[index]!)) < 0.03, `pace jumps near grade ${next}`));
  grades.filter((value) => value > 0).forEach((value) => assert.ok(paceOnSlope(value) < paceOnSlope(value - 0.01)));
  const gentle = steadyWalk(eastward(1), 1).speed / steadyWalk(eastward(0), 1).speed;
  assert.ok(gentle > 0.93, `a one degree rise slowed the walk to ${(gentle * 100).toFixed(0)}%`);
});

test('a climb shortens the stride instead of slowing the steps', () => {
  const level = steadyWalk(eastward(0), 1);
  [5, 10, 20, 30].forEach((degrees) => {
    const climb = steadyWalk(eastward(degrees), 1);
    assert.ok(climb.cadence > level.cadence * SLOWEST_CLIMB_CADENCE, `steps came at ${((climb.cadence / level.cadence) * 100).toFixed(0)}% of the level rate on ${degrees} degrees`);
    assert.ok(climb.speed / climb.cadence < level.speed / level.cadence, `strides did not shorten on ${degrees} degrees`);
  });
});

function worstPitchJump(ground: Ground, seconds: number): number {
  const simulation = createSimulation(ground, START, EAST);
  let previous = 0;
  let worst = 0;
  for (let t = 0; t < seconds; t += STEP) {
    simulation.step({ forward: 1, turn: 0 }, STEP);
    const pitch = trunkPitch(simulation);
    if (t > 1) worst = Math.max(worst, Math.abs(pitch - previous));
    previous = pitch;
  }
  return worst;
}

test('crossing a sharp ridge changes the lean gradually, with no jump between steps', () => {
  const overRidge = worstPitchJump(ridge(15, 4), 10);
  assert.ok(overRidge < LARGEST_LEAN_STEP, `lean jumped ${overRidge.toFixed(2)} degrees in a step over the ridge`);
});

function balance(pose: BodyPose, forward: Vec3): { readonly mass: number; readonly heel: number; readonly toe: number } {
  const trunk = scale(add(add(pose.pelvis, pose.belly), add(pose.chest, pose.head)), 0.25);
  const along = (point: Vec3): number => dot(sub(point, pose.pelvis), forward);
  const feet = [pose.ankleL, pose.ankleR, pose.toeL, pose.toeR].map(along);
  return { mass: along(trunk), heel: Math.min(...feet), toe: Math.max(...feet) };
}

test('the weight stays over the feet on climbs and descents', () => {
  [-25, -15, 15, 25].forEach((degrees) => {
    const simulation = createSimulation(eastward(degrees), START, EAST);
    for (let i = 0; i < SETTLE_STEPS + MEASURED_STEPS; i++) {
      simulation.step({ forward: 1, turn: 0 }, STEP);
      if (i < SETTLE_STEPS) continue;
      const { mass, heel, toe } = balance(simulation.body(), simulation.walker().forward);
      assert.ok(mass > heel - BALANCE_MARGIN && mass < toe + BALANCE_MARGIN, `on ${degrees} degrees the weight sat at ${mass.toFixed(2)} m with feet spanning ${heel.toFixed(2)} to ${toe.toFixed(2)} m`);
    }
  });
});
