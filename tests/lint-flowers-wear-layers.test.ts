/** @central Holds that no flower can be drawn without the shared layers of its skin, and that what names a part of it is never blended between corners. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { flowersWearLayers } from '../lint/flowers-wear-layers.js';
import { wholeNumbersStayWhole } from '../lint/whole-numbers-stay-whole.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { layers: flowersWearLayers, whole: wholeNumbersStayWhole } } }, rules: { 'ainaion/layers': 'error', 'ainaion/whole': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, file: string): readonly string[] => new Linter().verify(code, config, { filename: `src/engine/gpu/shaders/${file}.wgsl.ts` }).map(({ messageId }) => messageId!);

test('a new flower painted flat is refused, one that wears the shared layers is not', () => {
  assert.deepEqual(complaints('export const ORCHID = `let petal = vec3f(0.9);`;', 'orchid'), ['plain']);
  assert.deepEqual(complaints('export const ORCHID = `${FLOWER_SKIN_WGSL} let petal = vec3f(0.9);`;', 'orchid'), []);
  assert.deepEqual(complaints('/** no petals here */ export const STONE = `let paint = vec3f(0.9);`;', 'pebble'), []);
});

test('a flower that got its layers is struck from the list of those that wait', () => {
  assert.deepEqual(complaints('export const JUNGLE = `${FLOWER_SKIN_WGSL} let petal = vec3f(0.9);`;', 'jungle'), ['done']);
});

test('a part that is compared as a whole number must come flat', () => {
  const shader = (how: string): string => `export const ORCHID = \`struct Out { @builtin(position) clip: vec4f, @location(4) ${how}part: vec4f } if (in.part.z == -1.0) {}\`;`;
  assert.deepEqual(complaints(shader(''), 'stalk'), ['blended']);
  assert.deepEqual(complaints(shader('@interpolate(flat) '), 'stalk'), []);
});
