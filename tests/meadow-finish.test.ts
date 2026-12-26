import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meadowSoftness } from '../src/engine/gpu/finish-pass.ts';

const NOON = 0.9;

test('the soft finish belongs to someone standing in a meadow by day', () => {
  assert.equal(meadowSoftness(1, NOON, 1.6, 0), 1);
  assert.equal(meadowSoftness(0, NOON, 1.6, 0), 0, 'sand, snow and rock stay sharp');
  assert.equal(meadowSoftness(1, -0.2, 1.6, 0), 0, 'the night stays sharp');
  assert.equal(meadowSoftness(1, NOON, 1.6, 1), 0, 'a hall stays sharp');
  assert.equal(meadowSoftness(1, NOON, -1, 0), 0, 'a cave and the water stay sharp');
  assert.equal(meadowSoftness(1, NOON, 200, 0), 0, 'the view from the sky stays sharp');
});

test('the soft finish comes and goes without a step', () => {
  for (let metres = 0; metres < 60; metres += 0.5) {
    assert.ok(Math.abs(meadowSoftness(1, NOON, metres + 0.5, 0) - meadowSoftness(1, NOON, metres, 0)) < 0.05, `${metres} m`);
  }
});
