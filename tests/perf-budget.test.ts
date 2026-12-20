import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_STEPS_PER_FRAME, STEP_SECONDS } from '../src/engine/clock/fixed-step.ts';
import { SKY, SKY_DOWNSCALE } from '../src/engine/gpu/shaders/composite.wgsl.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { groupBounds } from '../src/engine/physics/footprints.ts';
import { createSimulation, planetGround } from '../src/engine/physics/simulation.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { FOOTPRINT, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const BUDGET = {
  meanStepMilliseconds: 4,
  heightEvaluationsPerWalkedStep: 12,
  heightEvaluationsStandingStill: 0,
  skyPixelShare: 0.25,
  skyStepsPerPixel: 16 + 24 * 6,
  worstFrameSimulationShare: 0.5,
};

test('a simulation step on the real planet stays inside its time budget', () => {
  const simulation = createSimulation(planetGround(buildPlanet(WORLD_SEED)));
  for (let i = 0; i < 120; i++) simulation.step({ forward: 1, turn: 0.1 }, STEP_SECONDS);
  const started = process.hrtime.bigint();
  for (let i = 0; i < 600; i++) simulation.step({ forward: 1, turn: 0.1 }, STEP_SECONDS);
  const mean = Number(process.hrtime.bigint() - started) / 1e6 / 600;
  assert.ok(mean < BUDGET.meanStepMilliseconds, `a step took ${mean.toFixed(2)} ms on average`);
  assert.ok(mean * MAX_STEPS_PER_FRAME < STEP_SECONDS * 1000 * MAX_STEPS_PER_FRAME * BUDGET.worstFrameSimulationShare, 'catch-up steps alone could eat the frame');
});

test('terrain noise is evaluated once per grid point, never again', () => {
  const planet = buildPlanet(WORLD_SEED);
  const simulation = createSimulation(planetGround(planet));
  for (let i = 0; i < 600; i++) simulation.step({ forward: 1, turn: 0 }, STEP_SECONDS);
  const walked = planet.heights.evaluations();
  assert.ok(walked / 600 < BUDGET.heightEvaluationsPerWalkedStep, `${(walked / 600).toFixed(1)} noise evaluations per step while walking`);
  const direction = simulation.walker().position;
  for (let i = 0; i < 1000; i++) planet.heights.heightAt(direction);
  assert.equal(planet.heights.evaluations() - walked, BUDGET.heightEvaluationsStandingStill);
});

test('the sky is marched for a quarter of the pixels with bounded steps', () => {
  assert.ok(1 / SKY_DOWNSCALE ** 2 <= BUDGET.skyPixelShare);
  assert.ok(SKY.atmosphereSteps + SKY.cloudSteps * (1 + SKY.cloudLightSteps) <= BUDGET.skyStepsPerPixel);
});

test('every footprint lies inside the bounding sphere the shader tests first', () => {
  const trail: Vec3[] = Array.from({ length: FOOTPRINT.capacity - 5 }, (_, index) => [index * 0.7, Math.sin(index * 0.3) * 4, 420]);
  const bounds = groupBounds(trail);
  assert.equal(bounds.length, Math.ceil(trail.length / FOOTPRINT.groupSize));
  trail.forEach((print, index) => {
    const bound = bounds[Math.floor(index / FOOTPRINT.groupSize)]!;
    assert.ok(distanceBetween(print, [bound[0]!, bound[1]!, bound[2]!]) + FOOTPRINT.reach <= bound[3]! + 1e-9);
  });
});
