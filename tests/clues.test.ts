import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { canWrite, CLUE_MESSAGES, type ClueName, KNITTED } from '../src/engine/world/index.ts';
import { CLUE_CHAMBER } from '../src/engine/world/script/clue-messages.ts';
import { GALLERY_CLUES, writeInGallery, writeInShip, writeOnRoot } from '../src/engine/world/clues/clue-walls.ts';
import { planGallery } from '../src/engine/world/cave/gallery-plan.ts';
import { isInsideHull } from '../src/engine/world/ship-deck.ts';
import { planRoots } from '../src/engine/world/roots/root-plan.ts';

const nameOf = (words: string): ClueName => (Object.keys(CLUE_MESSAGES) as ClueName[]).find((clue) => CLUE_MESSAGES[clue] === words)!;

test('the clues say what was approved, in letters the world has', () => {
  const approved = readFileSync('tests/clue-messages.txt', 'utf8').trim().split('\n').sort();
  assert.deepEqual(Object.values(CLUE_MESSAGES).sort(), approved);
  for (const words of approved) assert.ok(canWrite(KNITTED, words), words);
});

test('the clues on the white walls hang on empty walls', () => {
  const plan = planGallery();
  const signs = writeInGallery(plan, [0, 0, 0]);
  assert.deepEqual(new Set(signs.map(({ message }) => nameOf(message))), new Set(['mostBeautiful', 'noVoice', 'allWhite']));
  for (const { at, out } of signs.filter(({ message }) => nameOf(message) !== 'allWhite'))
    assert.ok(plan.slots.every((slot) => slot.facing[0] !== out[0] || Math.hypot(slot.at[0] - at[0], slot.at[2] - at[2]) > GALLERY_CLUES.clearOfWorks / 2));
});

test('the giants\' words lie on the root, and the rock keeps the words he must not forget', () => {
  assert.deepEqual([...new Set(writeOnRoot(planRoots()).map(({ message }) => nameOf(message)))], ['followMyHand']);
  assert.equal(CLUE_CHAMBER, 'giant hallway');
});

test('the clues in the ship are inside its hull, and one waits for the flight', () => {
  const [always, inFlight] = [writeInShip(false), writeInShip(true)];
  assert.ok([...always, ...inFlight].every(({ at }) => isInsideHull(at)));
  assert.deepEqual([...new Set(inFlight.map(({ message }) => nameOf(message)))], ['distracted']);
});
