/** @central Holds the rule that the being is whole black: its shader takes no texture, no paint and no light, while other people may. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { beingStaysBlack } from '../lint/being-stays-black.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'being-stays-black': beingStaysBlack } } }, rules: { 'ainaion/being-stays-black': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, piece: string): number => new Linter().verify(code, config, { filename: `src/engine/gpu/shaders/${piece}.wgsl.ts` }).length;
const PAINTED = ["import { PERSON_LIGHT_WGSL } from './person-light.wgsl.ts';", 'const W = `return textureLoad(skin, at, 0);`;', 'const W = `return in.color;`;', 'const W = `return vec4f(personLit(in.world, n, paint, 0.0), 1.0);`;'];

test('paint, texture and light are refused in the shader of the being', () => PAINTED.forEach((code) => assert.equal(complaints(code, 'figure'), 1, code)));

test('other people may be painted, and black passes', () => {
  PAINTED.forEach((code) => assert.equal(complaints(code, 'human'), 0, code));
  assert.equal(complaints('const W = `return vec4f(0.0, 0.0, 0.0, BODY_MARK);`;', 'figure'), 0);
});
