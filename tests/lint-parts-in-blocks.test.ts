/** @central Holds that whatever a building repeats is laid as a block, and that a thing made once may stand loose. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { partsInBlocks } from '../lint/parts-in-blocks.js';

const config = [{ plugins: { ainaion: { rules: { 'parts-in-blocks': partsInBlocks } } }, rules: { 'ainaion/parts-in-blocks': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string): number => new Linter().verify(code, config).length;

test('a part that is made anew for every copy is refused', () => {
  assert.equal(complaints("[1, 2].map((x) => turned([x, 0, 0], urn, 'gilt'));"), 1);
  assert.equal(complaints("Array.from({ length: 9 }, (_, x) => ({ form: 'run', at: [x, 0, 0] }));"), 1);
});

test('a block may be repeated, may repeat things within itself, and a thing made once stands as it is', () => {
  assert.equal(complaints("[1, 2].map((x) => blockOf('urn', [x, 0, 0], [turned(here, urn, 'gilt')]));"), 0);
  assert.equal(complaints("blockOf('lamp', at, globes.map((globe) => turned(globe, round, 'lamp')));"), 0);
  assert.equal(complaints("turned(here, urn, 'gilt');"), 0);
});
