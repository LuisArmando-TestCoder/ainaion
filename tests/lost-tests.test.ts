/** @central A change that writes over a test file is found out before it is handed over. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lostTests } from '../scripts/lost-tests.mjs';

const written = (...titles: readonly string[]): string => titles.map((title) => `test('${title}', () => {`).join('\n');

test('a test that is gone is named, and one that moved to another file is not', () => {
  assert.deepEqual(lostTests(written('a river has a shore', 'a lake has a shore'), written('a lake has a shore', 'a view is free'), ''), ['a river has a shore']);
});

test('a test dropped on purpose is named in the commit message', () => {
  assert.deepEqual(lostTests(written('a river has a shore'), '', 'Rivers dried up\n\nDrops test: a river has a shore'), []);
});
