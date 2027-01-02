/** @central Holds the rule that refuses a square made with pow. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { parser } from 'typescript-eslint';
import { squaresAreProducts } from '../lint/squares-are-products.js';

const config = [{ files: ['**/*.ts'], languageOptions: { parser }, plugins: { ainaion: { rules: { squares: squaresAreProducts } } }, rules: { 'ainaion/squares': 'error' } }] as unknown as Linter.Config[];
const complaints = (wgsl: string): number => new Linter().verify(`export const LIGHT = \`${wgsl}\`;`, config, { filename: 'src/engine/gpu/shaders/made.wgsl.ts' }).length;

test('a square of what may fall below zero is refused', () => {
  assert.equal(complaints('let a = 1.0 - pow((far - 0.8) / 0.045, 2.0);'), 1);
  assert.equal(complaints('let a = pow(reach.y / max(out, 0.06), 2.0);'), 1);
});

test('a product, another power and a base kept above zero are left alone', () => {
  assert.equal(complaints('let a = slant * slant;'), 0);
  assert.equal(complaints('let a = pow(max(1.0 - far, 0.0), 2.0) + pow(1.0 - clamp(far, 0.0, 1.0), 2.0) + pow(far, 1.5) + pow(seen.pixel / 0.002, 2.0);'), 0);
});
