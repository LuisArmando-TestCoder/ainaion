/** @central A graphics card that lets go of the world is waited for and taken back, with less to draw, and only one that is lost again and again ends the world. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARD_LOSSES, cardIsBack, createCardLosses } from '../src/app/card-losses.ts';
import { highestLevel, RENDER_SCALE } from '../src/app/render-scale.ts';

const RETINA = highestLevel(2);
const START = RENDER_SCALE.startLevel;
const lostTimes = (times: number): ReturnType<typeof createCardLosses> => {
  const losses = createCardLosses();
  for (let time = 0; time < times; time++) losses.note();
  return losses;
};

test('a card that was never lost may draw the finest picture', () => {
  assert.equal(createCardLosses().finestLevel(RETINA, START), RETINA);
});

test('each loss lowers the finest picture, down to a floor', () => {
  const levels = [1, 2, 3, 9].map((times) => lostTimes(times).finestLevel(RETINA, START));
  assert.deepEqual(levels, [START, START - 1, START - 2, CARD_LOSSES.coarsestLevel]);
});

test('only losses that follow on each other are too many', () => {
  assert.equal(lostTimes(CARD_LOSSES.most - 1).areTooMany(), false);
  assert.equal(lostTimes(CARD_LOSSES.most).areTooMany(), true);
  const losses = lostTimes(CARD_LOSSES.most - 1);
  losses.calm(CARD_LOSSES.calmSeconds);
  losses.note();
  assert.equal(losses.areTooMany(), false);
});

test('calm before a loss does not count after it', () => {
  const losses = lostTimes(1);
  losses.calm(CARD_LOSSES.calmSeconds - 1);
  losses.note();
  losses.calm(2);
  assert.equal(losses.finestLevel(RETINA, START), START - 1);
});

test('a card that answers late is waited for, and one that never answers is given up', async () => {
  let asked = 0;
  assert.equal(await cardIsBack(async () => ++asked === 3, async () => undefined), true);
  assert.equal(asked, 3);
  assert.equal(await cardIsBack(async () => false, async () => undefined), false);
});
