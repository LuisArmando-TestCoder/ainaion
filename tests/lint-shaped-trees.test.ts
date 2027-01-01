/** @central Holds that no tree is built of plain pipes: a limb without a layered form is refused wherever it is written. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { parser } from 'typescript-eslint';
import { shapedTrees } from '../lint/shaped-trees.js';

const config = [{ files: ['**/*.ts'], languageOptions: { parser }, plugins: { ainaion: { rules: { 'shaped-trees': shapedTrees } } }, rules: { 'ainaion/shaped-trees': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename: string): number => new Linter().verify(code, config, { filename }).length;

test('a trunk that is a plain pipe or a plain loft is refused, and a layered limb is not', () => {
  assert.equal(complaints('parts.tube(points, girthAt, 9, paint);', 'src/engine/mesh/woodland/new-tree.ts'), 1);
  assert.equal(complaints("gardenPart(lathe(profile, 9), paint, { matter: 'bark' });", 'src/engine/world/new-flora.ts'), 1);
  assert.equal(complaints("gardenPart(limbLoft(limb), paint, { matter: 'bark' });", 'src/engine/world/new-flora.ts'), 0);
  assert.equal(complaints("gardenPart(lathe(profile, 9), paint, { matter: 'post' });", 'src/engine/world/new-flora.ts'), 0);
  assert.equal(complaints('parts.tube(points, girthAt, 4, paint);', 'src/engine/mesh/woodland/plants.ts'), 0);
});
