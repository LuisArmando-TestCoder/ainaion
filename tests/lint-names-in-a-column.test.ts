import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { namesInAColumn } from '../lint/names-in-a-column.js';

const linter = new Linter();
const config = [{ plugins: { ainaion: { rules: { 'names-in-a-column': namesInAColumn } } }, rules: { 'ainaion/names-in-a-column': 'error' } }] as unknown as Linter.Config[];
const fixed = (code: string): string => linter.verifyAndFix(code, config).output;

test('names on one line are set in a column, in alphabetical order', () => {
  assert.equal(fixed("import { B, A } from './a.js';"), "import {\n  A,\n  B,\n} from './a.js';");
  assert.equal(fixed('const S = {\n  one: { B, A },\n};'), 'const S = {\n  one: {\n    A,\n    B,\n  },\n};');
  assert.equal(fixed("const N = ['B', 'A'];"), "const N = [\n  'A',\n  'B',\n];");
});

test('a single name, and a table of values, stay as they are', () => {
  for (const code of ["import { A } from './a.js';", 'const S = { b: 1, a: 2 };']) assert.equal(fixed(code), code);
});
