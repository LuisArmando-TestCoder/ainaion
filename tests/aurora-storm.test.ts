import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AURORA, AURORA_WGSL, auroraBorder } from '../src/engine/world/aurora.ts';
import { AURORA_STORM, EMISSION_SECONDS, auroraStorm, flickerKept, redGlow, stormEnergy, stormFlux, stormPulsing } from '../src/engine/world/aurora-storm.ts';

const CYCLE = AURORA_STORM.cycleSeconds;
const moments = Array.from({ length: CYCLE }, (_, second) => second);
const peakOf = (measure: (seconds: number) => number): number => moments.reduce((best, second) => (measure(second) > measure(best) ? second : best), 0);
const LARGEST_STEP = 0.06;

test('a storm repeats and never jumps from one second to the next', () => {
  for (const second of moments) {
    const now = auroraStorm(second);
    const next = auroraStorm(second + 1);
    const again = auroraStorm(second + CYCLE);
    for (const part of ['flux', 'energy', 'pulsing', 'red'] as const) {
      assert.ok(Math.abs(now[part] - next[part]) < LARGEST_STEP, `${part} jumps at ${second}`);
      assert.ok(Math.abs(now[part] - again[part]) < 1e-9, `${part} does not repeat at ${second}`);
      assert.ok(now[part] >= 0 && now[part] <= 1, `${part} leaves its range at ${second}`);
    }
  }
});

test('the quiet arc is dim and soft, the breakup bright and hard', () => {
  const quiet = CYCLE * AURORA_STORM.onsetAt * 0.5;
  const breakup = CYCLE * (AURORA_STORM.breakupAt + AURORA_STORM.recoveryAt) * 0.5;
  assert.ok(stormFlux(breakup) > stormFlux(quiet) * 2);
  assert.ok(stormEnergy(breakup) > stormEnergy(quiet) * 3);
  assert.equal(stormPulsing(quiet), 0);
  assert.equal(stormPulsing(breakup), 0);
});

test('the aurora pulsates only while the storm recovers', () => {
  const pulsing = moments.filter((second) => stormPulsing(second) > 0.05);
  assert.ok(pulsing.length > 0);
  assert.ok(pulsing.every((second) => second / CYCLE > AURORA_STORM.recoveryAt));
});

test('hard electrons reach deeper, so the lower border sinks as the storm builds', () => {
  assert.ok(auroraBorder(1) < auroraBorder(0));
  assert.equal(auroraBorder(0), AURORA.quietBorderMetres);
});

test('the red glow lags the storm because its line takes 110 seconds to answer', () => {
  const lag = (peakOf(redGlow) - peakOf(stormFlux) + CYCLE) % CYCLE;
  assert.ok(lag > 20 && lag < EMISSION_SECONDS.red, `red peaks ${lag} s after the flux`);
  const spread = (measure: (seconds: number) => number): number => Math.max(...moments.map(measure)) - Math.min(...moments.map(measure));
  assert.ok(spread(redGlow) < spread(stormFlux));
});

test('violet flickers freely, green barely, red not at all', () => {
  assert.ok(flickerKept('violet') > 0.99);
  assert.ok(flickerKept('green') < 0.1);
  assert.ok(flickerKept('red') < 0.001);
});

test('the sheet is laid out by the radial direction alone, so every ray points at the centre of the planet', () => {
  const sheet = AURORA_WGSL.slice(AURORA_WGSL.indexOf('fn auroraSheet'), AURORA_WGSL.indexOf('fn auroraLight'));
  assert.match(sheet, /fn auroraSheet\(radial: vec3f, storm: vec4f, seconds: f32\)/);
  assert.doesNotMatch(sheet, /above|origin|direction/);
});
