import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { createWalker, REPOSE_SLOPE, stepWalker, type Ground } from '../src/engine/physics/walker.ts';
import { createRng } from '../src/engine/rng/rng.ts';

const STEP = 1 / 60;
const MAX_SINK = 0.1;

test('the walker never falls through the sand on a long random walk', () => {
  const simulation = createSimulation(7);
  const random = createRng(3);
  let intent = { forward: 1, turn: 0 };
  for (let i = 0; i < 60 * 240; i++) {
    if (i % 90 === 0) intent = { forward: random() * 1.6 - 0.4, turn: random() * 2 - 1 };
    simulation.step(intent, STEP);
    const walker = simulation.walker();
    const surface = simulation.ground(walker.x, walker.z);
    assert.ok(Number.isFinite(walker.x) && Number.isFinite(walker.z), 'walker position became non-finite');
    assert.ok(walker.y <= surface && walker.y >= surface - MAX_SINK, `walker at ${walker.y} vs surface ${surface}`);
  }
});

test('the same seed and inputs replay to the same place', () => {
  const run = (): readonly [number, number] => {
    const simulation = createSimulation(11);
    for (let i = 0; i < 600; i++) simulation.step({ forward: 1, turn: Math.sin(i / 50) }, STEP);
    return [simulation.walker().x, simulation.walker().z];
  };
  assert.deepEqual(run(), run());
});

test('sand steeper than the angle of repose slides the walker downhill', () => {
  const steep: Ground = (x) => x * (REPOSE_SLOPE + 0.3);
  let walker = createWalker(0, 0, 0, steep);
  for (let i = 0; i < 120; i++) walker = stepWalker(walker, { forward: 0, turn: 0 }, STEP, steep).state;
  assert.ok(walker.x < -0.2, `walker stayed at x=${walker.x}`);
});

test('gentle slopes hold a resting walker still', () => {
  const gentle: Ground = (x) => x * (REPOSE_SLOPE - 0.2);
  let walker = createWalker(0, 0, 0, gentle);
  for (let i = 0; i < 120; i++) walker = stepWalker(walker, { forward: 0, turn: 0 }, STEP, gentle).state;
  assert.equal(walker.x, 0);
});

test('walking uphill is slower than walking downhill', () => {
  const ramp: Ground = (_, z) => z * 0.3;
  const speedAfter = (heading: number): number => {
    let walker = createWalker(0, 0, heading, ramp);
    for (let i = 0; i < 180; i++) walker = stepWalker(walker, { forward: 1, turn: 0 }, STEP, ramp).state;
    return walker.speed;
  };
  assert.ok(speedAfter(0) < speedAfter(Math.PI));
});
