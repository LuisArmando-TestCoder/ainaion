import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hides, hidingReach, planCave, shapeCave, signsBy, writeInHallway, writeOnDome, writeStory, writeUpTower, type WallSign } from '../src/engine/world/index.ts';

type Spot = WallSign['at'];

const shape = shapeCave(planCave());
const signs: readonly WallSign[] = [...writeUpTower(shape), ...writeInHallway(shape), ...writeOnDome(shape), ...writeStory(shape)];
const SPOTS_PER_SIGN = 6;
const EVERY = 40;
const sampled = signs.filter((_, index) => index % EVERY === 0);

const turns = (index: number, salt: number): number => {
  const wave = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return (wave - Math.floor(wave)) * 2 - 1;
};

const spotsAround = (sign: WallSign, index: number): readonly Spot[] => {
  const reach = hidingReach(sign) * 1.5;
  return Array.from({ length: SPOTS_PER_SIGN }, (_, spot): Spot => [0, 1, 2].map((axis) => sign.at[axis]! + turns(index * SPOTS_PER_SIGN + spot, axis) * reach) as unknown as Spot);
};

test('every sign that hides a spot is among the signs kept near that spot', () => {
  const near = signsBy(signs);
  let hidden = 0;
  sampled.forEach((sign, index) => {
    for (const spot of spotsAround(sign, index)) {
      const hiding = signs.filter((each) => hides(each, spot));
      const kept = new Set(near(spot));
      hidden += hiding.length;
      assert.ok(hiding.every((each) => kept.has(each)), `a sign hiding ${spot.join(' ')} is not kept near it`);
    }
  });
  assert.ok(hidden > sampled.length, 'too few spots fell behind writing for the check to mean anything');
});

test('a spot is asked about a handful of signs, not all the writing in the cave', () => {
  const near = signsBy(signs);
  const asked = signs.map((sign) => near(sign.at).length);
  assert.ok(Math.max(...asked) < signs.length / 10, `${Math.max(...asked)} of ${signs.length} signs are kept near one spot`);
});
