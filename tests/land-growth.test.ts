import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weaveAt, woven } from '../src/engine/techniques/land-growth.wgsl.ts';
import { VOLUNA_GROWTH, VOLUNA_MEADOW } from '../src/engine/world/planets/voluna.ts';

const SEED = 7;
const SPOTS = Array.from({ length: 20000 }, (_, k) => weaveAt([k * 3.77, k * 1.13 + 5, k * 0.521 - 3], VOLUNA_GROWTH, SEED));
const SHARES = [0.1, 0.25, 0.5, 0.75, 0.9];
const brightness = ([red, green, blue]: readonly [number, number, number]): number => 0.2126 * red + 0.7152 * green + 0.0722 * blue;

test('a border woven from clumps leaves whole colours whole', () => {
  for (const weave of [0, 0.3, 0.5, 1]) {
    assert.equal(woven(0, weave), 0);
    assert.equal(woven(1, weave), 1);
  }
});

test('weaving two colours keeps how much there is of each, so far land does not change as its clumps settle', () => {
  for (const share of SHARES) {
    const mean = SPOTS.reduce((sum, weave) => sum + woven(share, weave), 0) / SPOTS.length;
    assert.ok(Math.abs(mean - share) < 0.04, `${share} became ${mean}`);
  }
});

test('the broad shades of a grown land stay close, so no cloud of light lies on it like a brush stroke', () => {
  const { deep, light } = VOLUNA_MEADOW.shades;
  assert.ok(brightness(light) / brightness(deep) < 1.7);
});

test('the bands of a grown land come finer and finer, each a step the eye can follow', () => {
  const widths = VOLUNA_GROWTH.bands.map(({ metres }) => metres);
  for (const [coarse, fine] of [[widths[0], widths[1]], [widths[1], widths[2]]] as const) {
    assert.ok(coarse / fine > 2 && coarse / fine < 4);
  }
});
