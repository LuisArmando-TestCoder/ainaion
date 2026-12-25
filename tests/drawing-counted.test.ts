/** @central A page is ready only when every place was counted on that very page. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markOf, uncounted } from '../scripts/drawing-counted.mjs';

const NOTES: Readonly<Record<string, string>> = { garden: markOf('this page'), temple: markOf('an older page') };
const read = (place: string): string => NOTES[place] ?? '';

test('a place counted on an older page, or never, still has to be counted', () => {
  assert.deepEqual(uncounted(['garden', 'temple', 'cave'], markOf('this page'), read), ['temple', 'cave']);
});

test('a page whose places were all counted on it is ready', () => {
  assert.deepEqual(uncounted(['garden'], markOf('this page'), read), []);
});
