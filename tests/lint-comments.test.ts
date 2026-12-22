import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { noComments } from '../lint/no-comments.js';

const linter = new Linter();
const config = [{ plugins: { ainaion: { rules: { 'no-comments': noComments } } }, rules: { 'ainaion/no-comments': 'error' } }] as unknown as Linter.Config[];
const problemsIn = (code: string): number => linter.verify(code, config).length;

test('a file may open with one header that marks a central point', () => {
  assert.equal(problemsIn('/** @central The one place views are drawn. */\nconst a = 1;\n'), 0);
});

test('every other comment is still refused', () => {
  assert.equal(problemsIn('const a = 1;\n/** @central not at the top */\n'), 1);
  assert.equal(problemsIn('/** just a note */\nconst a = 1;\n'), 1);
  assert.equal(problemsIn('/** @central */\nconst a = 1;\n'), 1, 'the header must say what is centralized');
  assert.equal(problemsIn('const a = 1; // quick fix\n'), 1);
});
