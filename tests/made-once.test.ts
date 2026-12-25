/** @central A list made once is the same list every time its source is shown, and another source gets its own. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { madeOnce } from '../src/engine/math/made-once.ts';
import { levelsOf, seatsOf, smallShrinesOf } from '../src/engine/world/index.ts';

test('the same source is made once, and each source gets its own', () => {
  let made = 0;
  const doubled = madeOnce((source: readonly number[]) => {
    made += 1;
    return source.map((value) => value * 2);
  });
  const [first, second] = [[1, 2], [1, 2]];
  assert.equal(doubled(first), doubled(first));
  assert.notEqual(doubled(first), doubled(second));
  assert.deepEqual(doubled(second), [2, 4]);
  assert.equal(made, 2);
});

test('the temple hands out the same levels, seats and small shrines however often the ground asks', () => {
  const landings = [{ x: [70, 80], z: [3, 18], top: -20 }] as const;
  for (const listOf of [levelsOf, seatsOf, smallShrinesOf]) {
    assert.equal(listOf({ landings }), listOf({ landings }));
    assert.notEqual(listOf({ landings }), listOf({ landings: [...landings] }));
  }
});
