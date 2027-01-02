import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allottedRays, FIRE_BUDGET, type FireAsked, FLAME, raysOf } from '../src/engine/mappings/fire/index.ts';

const WALKS_ON_A_RAY = FLAME.steps[1] + 2 * FLAME.looksCloser + 1;
const MOST_WALKS = 2_600_000;
const wild = (covers: number): FireAsked => ({ covers, isCalm: false });
const spentBy = (asked: readonly FireAsked[]): number => raysOf(asked, allottedRays(asked));

test('the work of one picture has a limit, whatever burns and however large the picture is', () => {
  const pictures = [1280 * 800, 2560 * 1600, 3840 * 2160].flatMap((pixels) => [[wild(pixels)], [wild(pixels), wild(pixels), wild(pixels / 3)], Array.from({ length: 96 }, () => wild(2000)), [...Array.from({ length: 40 }, () => ({ covers: 100, isCalm: true })), wild(pixels)]]);
  for (const asked of pictures) assert.ok(spentBy(asked) <= FIRE_BUDGET.rays, `${spentBy(asked)} rays`);
  assert.ok(FIRE_BUDGET.rays * WALKS_ON_A_RAY <= MOST_WALKS);
});

test('a body that fills a picture is walked at a quarter of its width, and a far fire sharp', () => {
  assert.equal(allottedRays([wild(1280 * 800)]).divisor, 4);
  assert.deepEqual(allottedRays([wild(900), wild(400_000)]).isSharp, [true, false]);
});
