/** @central Every way of the gallery that lies on Voluna leads somewhere real. These tests hold that each one stands in the land beyond the rift with a direction to look in, and that a name the recipe has lost is an error and not a missing tile. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cross, dot, length, normalize } from '../src/engine/math/index.ts';
import { rootSpace, volunaAt } from '../src/engine/world/index.ts';
import { volunaOutlooks } from '../src/app/voluna-outlooks.ts';
import { FOUND_LANDS, FOUND_WAYS } from '../src/app/ways.ts';

const SEED = 7;
const DEEPEST = 500;
const foot = normalize([0.3, 0.8, -0.5]);
const room = rootSpace({ foot, inward: cross(foot, [0, 0, 1]) });
const recipe = volunaAt(room);
const land = { room, radius: recipe.shape.radius, places: recipe.places(SEED) };
const waysOnVoluna = FOUND_WAYS.filter((way) => FOUND_LANDS[way].planet === 'voluna');

test('every way on Voluna has an outlook in the land beyond the rift', () => {
  const outlooks = volunaOutlooks(land);
  assert.deepEqual(Object.keys(outlooks).toSorted(), waysOnVoluna.toSorted());
  for (const [way, outlook] of Object.entries(outlooks)) {
    const { at, toward } = outlook();
    assert.ok([...at, ...toward].every(Number.isFinite), way);
    assert.ok(Math.abs(length(at) - land.radius) < DEEPEST, `${way} lies ${length(at)} m from the heart of Voluna`);
    assert.ok(length(toward) > 0.5 && Math.abs(dot(normalize(toward), normalize(at))) < 0.5, `${way} looks along the ground`);
  }
});

test('a place the recipe of Voluna has lost is an error, never a way that quietly goes missing', () => {
  assert.throws(() => volunaOutlooks({ ...land, places: {} }).jungle(), /names no place "jungle"/);
});
