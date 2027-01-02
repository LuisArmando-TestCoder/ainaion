/** @central Holds the rule that refuses furniture nobody can use. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { parser } from 'typescript-eslint';
import { tellsWhatItAccepts } from '../lint/tells-what-it-accepts.js';

const config = [{ files: ['**/*.ts'], languageOptions: { parser }, plugins: { ainaion: { rules: { tells: tellsWhatItAccepts } } }, rules: { 'ainaion/tells': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string): number => new Linter().verify(code, config, { filename: 'src/engine/world/made.ts' }).length;

test('a seat, a bed or a table that says nothing is refused, and anything else is left alone', () => {
  assert.equal(complaints("const made = { name: 'reading bench', solids: [] };"), 1);
  assert.equal(complaints("const made = { name: 'side table', solids: [], accepts: [takesThings(top)] };"), 0);
  assert.equal(complaints("const made = { name: 'table lamp', solids: [] };"), 0);
});

test('whoever no longer owes it leaves the list', () => {
  assert.equal(complaints("const made = { name: 'deck chair', solids: [] };"), 0);
  assert.equal(complaints("const made = { name: 'deck chair', solids: [], accepts: [takesSitter(seat)] };"), 1);
});
