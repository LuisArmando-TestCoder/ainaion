/** @central A burrow of world/burrow grows in any rock. Walls that no planet has are waved by dice, and in every one of them the same recipe must cut a hall, stairs and all its wished rooms, with none overlapping, all covered by rock, every window in the open and every room reached from outside. Rock too thin for it is refused with the reason. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Burrow, type BurrowRecipe, doMeet, growBurrow, OUTSIDE, type Rock, type RoomWish } from '../src/engine/world/burrow/index.ts';
import { diceOf } from '../src/engine/world/dice.ts';

const WALLS = [1, 2, 3, 4, 5, 6];
const CORNERS = [0, 1] as const;
const SILL_IS_DEEP = 4;

const recipe: BurrowRecipe = {
  seed: 11, storey: 4, wall: 0.3, cover: 1, levels: [0, 2], along: [-34, 34], into: [-10, 16], apart: 3.4,
  hall: { front: 0.5, deep: 7, wide: 7, tall: 7 },
  hallway: { wide: 2, tall: 2.8, winds: [2.4, 3.2] },
  stairs: { deep: 6, wide: 3, tall: 7, asides: [-13, 12] },
  gate: { half: 1, tall: 2.6, rise: 1 }, door: { half: 0.5, tall: 2.2, rise: 0.3 }, arch: { half: 0.8, tall: 2.5, rise: 0.8 }, balcony: { half: 1.5, tall: 2.6, rise: 0.7 },
  window: { half: 0.5, tall: 1.6, rise: 0.5, sill: 0.8, proud: 0.05, framed: 0.3, deepest: 5, uneven: 2, outlook: 10, aside: 0.4 },
  tries: 400, attempts: 20,
};
const wishes: readonly RoomWish[] = Array.from({ length: 7 }, (_, nth) => ({ name: `room ${nth}`, deep: 4 + (nth % 3), wide: 4 + (nth % 2), tall: 2.8, windows: nth % 3 === 2 ? 0 : 1 }));

function wavedWall(seed: number): Rock {
  const dice = diceOf(seed, 9);
  const waves = Array.from({ length: 4 }, () => ({ along: 0.05 + dice() * 0.12, up: 0.05 + dice() * 0.1, turned: dice() * 6, by: 0.2 + dice() * 0.5 }));
  return ([ahead, up, aside]) => ahead + SILL_IS_DEEP - waves.reduce((sum, wave) => sum + wave.by * Math.sin(aside * wave.along + up * wave.up + wave.turned), 0);
}

function reachedFrom({ doorways }: Burrow, start: string): ReadonlySet<string> {
  const met = new Set([start]);
  for (const name of met) for (const { from, to, closes } of doorways) if (closes !== 'glass' && (from === name || to === name)) met.add(from === name ? to : from);
  return met;
}

const cornersOf = ({ low, high }: Burrow['cells'][number]) => CORNERS.flatMap((x) => CORNERS.flatMap((y) => CORNERS.map((z) => [[low, high][x]![0], [low, high][y]![1], [low, high][z]![2]] as const)));

for (const seed of WALLS) test(`a burrow grows whole in made-up wall ${seed}`, () => {
  const rock = wavedWall(seed);
  const burrow = growBurrow(recipe, wishes, rock);
  const { cells, windows } = burrow;
  cells.forEach((cell, nth) => cells.slice(nth + 1).forEach((other) => assert.ok(!doMeet(cell, other), `${cell.name} and ${other.name} overlap`)));
  for (const cell of cells) for (const corner of cornersOf(cell)) assert.ok(rock(corner) > 0, `${cell.name} breaks out of the rock`);
  const reached = reachedFrom(burrow, OUTSIDE);
  for (const { name } of [...cells, ...wishes]) assert.ok(reached.has(name), `nothing leads to ${name}`);
  assert.equal(windows.length, wishes.reduce((sum, wish) => sum + wish.windows, 0));
  for (const { cell, at: [ahead, up, aside] } of windows) assert.ok(rock([ahead - 0.1, up + 0.8, aside]) <= 0, `the window of ${cell} is under rock`);
});

test('the same recipe in the same rock grows the same burrow', () => {
  assert.deepEqual(growBurrow(recipe, wishes, wavedWall(1)), growBurrow(recipe, wishes, wavedWall(1)));
});

test('rock too thin for a burrow is refused with the reason', () => {
  const thin: Rock = ([ahead]) => Math.min(ahead, 5 - ahead);
  assert.throws(() => growBurrow({ ...recipe, tries: 40, attempts: 2 }, wishes, thin), /no burrow fits here/);
});
