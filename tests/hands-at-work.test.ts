import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as settled } from 'node:timers/promises';
import { createHandsAtWork } from '../src/engine/math/hands-at-work.ts';

test('many hands work while somebody waits, and only a few once the ground is there', async () => {
  const held: { readonly hand: number; readonly chore: number; readonly finish: () => void }[] = [];
  const letGo: number[] = [];
  const hands = [0, 1, 2, 3].map((hand) => (chore: number) => new Promise<number>((done) => held.push({ hand, chore, finish: () => done(chore * 10) })));
  const work = createHandsAtWork(hands, { ahead: 3, mostUrgent: (waiting) => waiting.indexOf(Math.max(...waiting)), rest: { keeps: 2, letGo: (hand) => letGo.push(hand) } });
  const answers = Promise.all(Array.from({ length: 12 }, (_, chore) => work.ask(chore)));
  assert.deepEqual(held.map(({ hand }) => hand), [0, 1, 2, 3]);
  held.splice(0, 1)[0]!.finish();
  await settled();
  assert.equal(held.at(-1)!.chore, 11, 'the most urgent goes first');
  work.calm();
  assert.deepEqual(letGo, [], 'nobody is let go in the middle of a chore');
  while (held.length > 0) {
    held.splice(0).forEach(({ finish }) => finish());
    await settled();
    assert.ok(held.every(({ hand }) => hand < 2), 'a spare hand got another chore');
  }
  assert.deepEqual(letGo.toSorted(), [2, 3]);
  assert.deepEqual(await answers, Array.from({ length: 12 }, (_, chore) => chore * 10));
});
