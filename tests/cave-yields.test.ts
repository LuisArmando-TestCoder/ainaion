/** @central The stone of the first caves keeps its measure where something rests on its very triangles, and gives way to its layered shape everywhere else. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_YIELDS, caveYields } from '../src/engine/mesh/cave/cave-yields.ts';
import type { Spot } from '../src/engine/world/cave/cave-plan.ts';

const WORD: Spot = [4, 2, 60];
const LEAF: Spot = [-20, 3, 90];
const NEWT: Spot = [30, 5, 140];
const ROOM: Spot = [80, 2, 200];
const yieldsAt = caveYields({ words: [{ at: WORD }], plants: [{ at: LEAF }], dens: [{ at: NEWT }], rooms: [{ at: ROOM }] });
const beside = ([x, y, z]: Spot, metres: number): Spot => [x + metres, y, z];

test('stone stands still under words, leaves, newts and rooms, and by the door', () => {
  for (const [at, metres] of [[WORD, CAVE_YIELDS.words.within[0]], [LEAF, CAVE_YIELDS.plants.within[0]], [NEWT, CAVE_YIELDS.dens.within[0]], [ROOM, CAVE_YIELDS.rooms.within[0]]] as const) {
    assert.equal(yieldsAt(beside(at, metres * 0.99)), 0);
  }
  assert.equal(yieldsAt([0, 0, CAVE_YIELDS.door[0] * 0.99]), 0);
});

test('stone is free where nothing rests on it', () => {
  for (const [at, metres] of [[WORD, CAVE_YIELDS.words.within[1]], [LEAF, CAVE_YIELDS.plants.within[1]], [NEWT, CAVE_YIELDS.dens.within[1]], [ROOM, CAVE_YIELDS.rooms.within[1]]] as const) {
    assert.equal(yieldsAt(beside(at, metres * 1.01)), 1);
  }
});

test('no place is looked for farther off than its cells reach', () => {
  for (const { within, cell } of [CAVE_YIELDS.words, CAVE_YIELDS.plants, CAVE_YIELDS.dens, CAVE_YIELDS.rooms]) assert.ok(within[1] <= cell);
});
