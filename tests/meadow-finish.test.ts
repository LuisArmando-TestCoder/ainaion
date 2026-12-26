import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meadowFinish, type MeadowFinish } from '../src/engine/gpu/finish-pass.ts';
import { FINISH } from '../src/engine/gpu/shaders/finish.wgsl.ts';

const NOON = 0.9;
const NIGHT = -0.4;
const EYES = 1.6;
const FIELDS = ['softness', 'warmth', 'sharpWithin', 'softestAt'] as const satisfies readonly (keyof MeadowFinish)[];

test('the soft finish belongs to someone standing in a meadow, by day and by night', () => {
  for (const sun of [NOON, NIGHT]) {
    assert.equal(meadowFinish(1, sun, EYES, 0).softness, 1);
    assert.equal(meadowFinish(0, sun, EYES, 0).softness, 0, 'sand, snow and rock stay sharp');
    assert.equal(meadowFinish(1, sun, EYES, 1).softness, 0, 'a hall stays sharp');
    assert.equal(meadowFinish(1, sun, -1, 0).softness, 0, 'a cave and the water stay sharp');
    assert.equal(meadowFinish(1, sun, 200, 0).softness, 0, 'the view from the sky stays sharp');
  }
});

test('the golden light is for the day alone, and the night softens closer by', () => {
  const [noon, night] = [meadowFinish(1, NOON, EYES, 0), meadowFinish(1, NIGHT, EYES, 0)];
  assert.deepEqual([noon.warmth, noon.sharpWithin, noon.softestAt], [1, ...FINISH.softBetweenMetres.day]);
  assert.deepEqual([night.warmth, night.sharpWithin, night.softestAt], [0, ...FINISH.softBetweenMetres.night]);
});

test('the soft finish comes and goes without a step', () => {
  for (let metres = 0; metres < 60; metres += 0.5) {
    assert.ok(Math.abs(meadowFinish(1, NOON, metres + 0.5, 0).softness - meadowFinish(1, NOON, metres, 0).softness) < 0.05, `${metres} m`);
  }
  const span = FINISH.softBetweenMetres.day[1] - FINISH.softBetweenMetres.night[1];
  for (let sun = -0.5; sun < 1; sun += 0.002) {
    const [before, after] = [meadowFinish(1, sun, EYES, 0), meadowFinish(1, sun + 0.002, EYES, 0)];
    for (const field of FIELDS) assert.ok(Math.abs(after[field] - before[field]) < 0.05 * (field === 'softness' || field === 'warmth' ? 1 : span), `${field} at ${sun}`);
  }
});
