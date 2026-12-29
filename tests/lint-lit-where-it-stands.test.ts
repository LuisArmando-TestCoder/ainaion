/** @central Holds the rule that a being is lit by the place it stands in: one that takes the light of the open sky everywhere is refused and sent to the shared light of bodies. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { litWhereItStands } from '../lint/lit-where-it-stands.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'lit-where-it-stands': litWhereItStands } } }, rules: { 'ainaion/lit-where-it-stands': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, piece: string): readonly string[] => new Linter().verify(code, config, { filename: `src/engine/gpu/shaders/${piece}.wgsl.ts` }).map(({ message }) => message);
const UNDER_THE_SKY = 'const W = `return vec4f(litSurface(in.world, n, skin, 1.0), 1.0);`;';

test('a being that takes the open sky everywhere is refused and sent to the light of bodies', () => {
  const found = complaints(UNDER_THE_SKY, 'giant');
  assert.equal(found.length, 1);
  assert.match(found[0]!, /litWhereItStands/);
});

test('a being that asks where it stands passes, and so does what never walks indoors', () => {
  assert.deepEqual(complaints('const W = `return vec4f(litWhereItStands(in.world, n, skin, owner), 1.0);`;', 'giant'), []);
  assert.deepEqual(complaints(UNDER_THE_SKY, 'timber'), []);
});
