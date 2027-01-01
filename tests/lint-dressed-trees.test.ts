/** @central Holds that no tree of any world is drawn without layered bark, moss and leaves: every shader that paints trees today has them, and a new one without them is refused. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { parser } from 'typescript-eslint';
import { BARE, dressedTrees } from '../lint/dressed-trees.js';
import { ELEMENTS } from '../lint/one-element.js';

const config = [{ files: ['**/*.ts'], languageOptions: { parser }, plugins: { ainaion: { rules: { 'dressed-trees': dressedTrees } } }, rules: { 'ainaion/dressed-trees': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, piece: string): readonly string[] => new Linter().verify(code, config, { filename: `src/engine/gpu/shaders/${piece}.wgsl.ts` }).map(({ message }) => message);
const shaderOf = (piece: string): string => `src/engine/gpu/shaders/${piece}.wgsl.ts`;

test('every tree that stands today is dressed', () => {
  const pieces = [...ELEMENTS.trees.home, ...ELEMENTS.trees.apart, ...ELEMENTS.lightTrees.home, ...ELEMENTS.snowThickets.home, ...ELEMENTS.sanctuaries.home].filter((piece) => existsSync(shaderOf(piece)));
  for (const piece of pieces) assert.deepEqual(complaints(readFileSync(shaderOf(piece), 'utf8'), piece), [], piece);
  for (const piece of BARE) assert.ok(pieces.includes(piece), piece);
});

test('a tree without bark, moss or leaves is refused, wherever it is written', () => {
  const naked = 'export const PINE = `@fragment fn paints() {}`;';
  const half = 'export const PINE = `${livingTreeWgsl()} @fragment fn paints() { livingWood(spot); }`;';
  const whole = 'export const PINE = `${livingTreeWgsl()} @fragment fn paints() { livingWood(spot); livingNeedle(place); }`;';
  assert.equal(complaints(naked, 'jungle').length, 1);
  assert.equal(complaints(half, 'jungle').length, 1);
  assert.deepEqual(complaints(whole, 'jungle'), []);
  assert.equal(complaints("export const MANGROVE = `const BARK = ${matter('bark')}; @fragment fn paints() {}`;", 'mangrove').length, 1);
  assert.deepEqual(complaints(naked, 'boat-light'), []);
});
