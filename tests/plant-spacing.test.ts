import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/index.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { createSpacing, type PlantRoom, roomBetween } from '../src/engine/world/index.ts';

const TREE: PlantRoom = { stem: 0.8, spread: 7, from: 6, to: 18 };
const FERN: PlantRoom = { stem: 0.1, spread: 1.1, from: 0, to: 1.4 };
const FLOWER: PlantRoom = { stem: 0.02, spread: 0.2, from: 0, to: 0.5 };
const ROUND = 4767;

type Dice = () => number;
const sownIn = (dice: Dice, spotOf: (dice: Dice) => Vec3): { spot: Vec3; room: PlantRoom }[] => {
  const spacing = createSpacing();
  return [TREE, FERN, FLOWER].flatMap((room, kind) => Array.from({ length: [60, 700, 4000][kind]! }, () => ({ spot: spotOf(dice), room })).filter(({ spot }) => spacing.claims(spot, room)));
};

const flat = (dice: Dice): Vec3 => [dice() * 60, 0, dice() * 60];
const onABall = (dice: Dice): Vec3 => {
  const [x, y] = [(dice() - 0.5) * 60, (dice() - 0.5) * 60];
  const far = Math.hypot(x, y, ROUND);
  return [(x / far) * ROUND, (y / far) * ROUND, (ROUND / far) * ROUND];
};

for (const [ground, spotOf] of Object.entries({ 'flat ground': flat, 'a round planet': onABall })) {
  test(`no plant stands in another on ${ground}, whatever their kinds`, () => {
    const plants = sownIn(createRng(5), spotOf);
    plants.forEach((one, index) => {
      for (const other of plants.slice(index + 1)) {
        const apart = Math.hypot(...one.spot.map((value, axis) => value - other.spot[axis]!));
        assert.ok(apart >= roomBetween(one.room, other.room), `${apart.toFixed(2)} m apart, ${roomBetween(one.room, other.room).toFixed(2)} m needed`);
      }
    });
    assert.ok(plants.filter(({ room }) => room === FLOWER).length > 800, 'flowers still grow thick between them');
  });
}

test('flowers grow beneath a crown but not through its trunk', () => {
  const spacing = createSpacing();
  assert.ok(spacing.claims([0, 0, 0], TREE));
  assert.ok(!spacing.isFree([0.9, 0, 0], FLOWER));
  assert.ok(spacing.isFree([1.1, 0, 0], FLOWER));
  assert.ok(!spacing.isFree([1.5, 0, 0], FERN), 'the leaves of a fern would enter the trunk');
  assert.ok(!spacing.isFree([13, 0, 0], TREE), 'two crowns of one height do not cross');
});
