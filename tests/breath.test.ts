import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breathVoice, BREATH_VOICE } from '../src/app/audio/breath-voice.ts';
import { gainUnder, OPEN, SIDECHAIN, stepSidechain } from '../src/app/audio/sidechain.ts';
import { airflow, BREATH, CALM, depthFor, lungFill, rateFor, stepBreath, type BreathState } from '../src/engine/body/breath.ts';
import { combinedDemand, EFFORT, RESTED, stepEffort, type Demand } from '../src/engine/body/effort.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { PACES, type Ground } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const FLAT: Ground = { under: () => ({ radius: 420 }) };
const HILL: Ground = { under: (direction) => ({ radius: 420 + Math.tan(0.3) * 420 * direction[0] }) };
const START: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const LEVELS = Array.from({ length: 21 }, (_, index) => index / 20);

function run(simulation: Simulation, forward: number, seconds: number, demands: readonly Demand[] = []): void {
  for (let t = 0; t < seconds; t += STEP) simulation.step({ forward, turn: 0 }, STEP, demands);
}

test('every source of effort adds to one total that never passes full effort', () => {
  assert.equal(combinedDemand([]), 0);
  assert.ok(Math.abs(combinedDemand([{ source: 'pace', level: 0.5 }, { source: 'carry', level: 0.5 }]) - 0.75) < 1e-12);
  assert.ok(combinedDemand([{ source: 'pace', level: 0.4 }, { source: 'swim', level: 0.3 }]) > 0.4);
  assert.equal(combinedDemand([{ source: 'pace', level: 3 }, { source: 'climb', level: 0.9 }]), 1);
  assert.equal(combinedDemand([{ source: 'odd', level: -2 }]), 0);
});

test('exertion builds with ease and recovers more slowly than it built', () => {
  const flatOut: readonly Demand[] = [{ source: 'pace', level: 1 }];
  let effort = RESTED;
  for (let t = 0; t < EFFORT.buildSeconds; t += STEP) effort = stepEffort(effort, flatOut, STEP);
  const built = effort.exertion;
  assert.ok(built > 0.6 && built < 0.66);
  for (let t = 0; t < EFFORT.buildSeconds; t += STEP) effort = stepEffort(effort, [], STEP);
  assert.ok(effort.exertion > built * 0.6, 'recovery was as quick as the build-up');
});

test('harder effort always breathes faster and deeper', () => {
  LEVELS.slice(1).forEach((level, index) => {
    assert.ok(rateFor(level) > rateFor(LEVELS[index]!));
    assert.ok(depthFor(level) > depthFor(LEVELS[index]!));
  });
  assert.equal(rateFor(0), BREATH.restingRate);
  assert.equal(rateFor(1), BREATH.hardestRate);
  assert.equal(depthFor(1), 1);
});

test('the breath never jumps: airflow and lung fill stay continuous while effort swings', () => {
  let breath: BreathState = CALM;
  let flowBefore = airflow(breath);
  let fillBefore = lungFill(breath);
  for (let t = 0; t < 40; t += STEP) {
    const exertion = t % 16 < 8 ? 1 : 0;
    breath = stepBreath(breath, exertion, 0, STEP);
    assert.ok(Math.abs(airflow(breath) - flowBefore) < 0.12, `airflow jumped at ${t.toFixed(2)} s`);
    assert.ok(Math.abs(lungFill(breath) - fillBefore) < 0.08, `lung fill jumped at ${t.toFixed(2)} s`);
    flowBefore = airflow(breath);
    fillBefore = lungFill(breath);
  }
});

test('a hard knock holds the breath for a moment, then it carries on from where it was', () => {
  let breath: BreathState = { ...CALM, phase: 0.2 };
  breath = stepBreath(breath, 0.5, 1, STEP);
  const caught = breath.phase;
  assert.equal(airflow(breath), 0);
  for (let t = 0; t < BREATH.longestHold * 0.8; t += STEP) breath = stepBreath(breath, 0.5, 0, STEP);
  assert.equal(breath.phase, caught);
  for (let t = 0; t < 1; t += STEP) breath = stepBreath(breath, 0.5, 0, STEP);
  assert.notEqual(breath.phase, caught);
});

test('sprinting, then stopping: breathing gets heavy, and stays heavy for a while after', () => {
  const simulation = createSimulation(FLAT, START, EAST);
  run(simulation, 0, 3);
  const resting = simulation.breath();
  run(simulation, PACES.sprint, 10);
  const sprinting = simulation.breath();
  run(simulation, 0, 3);
  const justStopped = simulation.breath();
  run(simulation, 0, 40);
  const recovered = simulation.breath();
  assert.ok(sprinting.breathsPerMinute > resting.breathsPerMinute * 2.5);
  assert.ok(sprinting.depth > resting.depth * 2.5);
  assert.ok(justStopped.breathsPerMinute > resting.breathsPerMinute * 1.8, 'breath settled the instant the being stopped');
  assert.ok(recovered.breathsPerMinute < resting.breathsPerMinute * 1.1);
});

test('climbing and outside moves raise the same effort', () => {
  const exertionAfter = (ground: Ground, demands: readonly Demand[]): number => {
    const simulation = createSimulation(ground, START, EAST);
    run(simulation, 1, 8, demands);
    return simulation.effort().exertion;
  };
  const level = exertionAfter(FLAT, []);
  assert.ok(exertionAfter(HILL, []) > level + 0.1);
  assert.ok(exertionAfter(FLAT, [{ source: 'carrying a stone', level: 0.6 }]) > level + 0.3);
});

test('the voice is silent between breaths, louder with depth, and brighter breathing in', () => {
  const shallow: BreathState = { ...CALM, phase: CALM.inhaleShare / 2 };
  const deep: BreathState = { ...shallow, depth: 1 };
  const out: BreathState = { ...shallow, phase: (1 + CALM.inhaleShare) / 2 };
  assert.equal(breathVoice({ ...CALM, phase: 0 }).loudness, 0);
  assert.ok(breathVoice(deep).loudness > breathVoice(shallow).loudness * 3);
  assert.ok(breathVoice(deep).loudness <= BREATH_VOICE.loudest);
  assert.ok(breathVoice(shallow).brightness > breathVoice(out).brightness);
});

const QUIETEST_UNDER_A_HIT = 0.7;

test('a step dampens the breath a little, never silences it, and lets it back smoothly', () => {
  const struck = stepSidechain(OPEN, [0.6], STEP);
  assert.ok(Math.abs(gainUnder(struck) - (1 - 0.6 * SIDECHAIN.deepestDuck)) < 1e-12);
  let chain = struck;
  let before = gainUnder(chain);
  for (let t = 0; t < SIDECHAIN.releaseSeconds * 5; t += STEP) {
    chain = stepSidechain(chain, [], STEP);
    assert.ok(gainUnder(chain) >= before);
    before = gainUnder(chain);
  }
  assert.ok(gainUnder(chain) > 0.99);
  [0.2, 1, 5, 50].forEach((strength) => assert.ok(gainUnder(stepSidechain(OPEN, [strength, strength], STEP)) >= QUIETEST_UNDER_A_HIT - 1e-12, `a hit of ${strength} silenced the breath`));
  assert.ok(gainUnder(stepSidechain(struck, [0.2], STEP)) < gainUnder(stepSidechain(OPEN, [0.2], STEP)), 'a softer hit cut the duck short');
});

const SUBTLE = { loudestBreath: 0.05, deepestSwellMetres: 0.003, faintestSwellMetres: 0.001 } as const;

test('breathing stays subtle: even the hardest breath is quiet and the chest swells by a millimetre or two', () => {
  assert.ok(BREATH_VOICE.loudest <= SUBTLE.loudestBreath, `the loudest breath is ${BREATH_VOICE.loudest}`);
  const simulation = createSimulation({ under: () => ({ radius: 420 }) }, [0, 0, 1], [1, 0, 0]);
  let deepest = 0;
  for (let frame = 0; frame < 600; frame++) {
    simulation.step({ forward: PACES.sprint, turn: 0 }, 1 / 60);
    deepest = Math.max(deepest, simulation.chestSwell());
  }
  assert.ok(deepest > SUBTLE.faintestSwellMetres, `the chest barely moved: ${deepest} m`);
  assert.ok(deepest <= SUBTLE.deepestSwellMetres, `the chest swelled ${deepest} m`);
});
