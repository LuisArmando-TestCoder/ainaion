/** @central Holds the rule that keeps palms and tree ferns out of every world, and lets the low ferns stay. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { noPalms } from '../lint/no-palms.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'no-palms': noPalms } } }, rules: { 'ainaion/no-palms': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename: string): number => new Linter().verify(code, config, { filename }).length;
const ROOTS = 'src/engine/world/roots/jungle.ts';
const WOODS = 'src/engine/world/woodland/thicket.ts';

test('palms and tree ferns are refused under every name they had', () => {
  for (const code of ['const BUSHES = { goldenCane: { perSquare: 1 } };', 'const TREE_FERN = { tall: 4.6 };', 'const palm = () => 1;', 'function treeFern() {}']) assert.equal(complaints(code, WOODS), 1, code);
  for (const code of ['const JUNGLE = { fern: { perSquare: 1 } };', 'function fern() {}']) assert.equal(complaints(code, ROOTS), 1, code);
});

test('low ferns, fronds on a trunk and the palms of hands pass', () => {
  assert.equal(complaints('const FLORA = { fern: { perSquare: 1 } };', WOODS), 0);
  assert.equal(complaints('const MATTER = { fern: 2 }; const DWELLERS = { ferns: [34, 6] };', ROOTS), 0);
  assert.equal(complaints('const palm = [0, 1, 0];', 'src/engine/body/hands.ts'), 0);
});
