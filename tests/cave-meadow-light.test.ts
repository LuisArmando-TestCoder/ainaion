import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meadowFrame } from '../src/engine/gpu/cave-meadow-pass.ts';
import { CAVE_LAWN } from '../src/engine/gpu/shaders/cave-wall.wgsl.ts';
import { CAVE_WEATHER } from '../src/engine/gpu/shaders/lawn-light.wgsl.ts';
import { FAR_CAVE_LOOK } from '../src/engine/gpu/shaders/far-cave.wgsl.ts';
import { GREAT_CAVE_LOOK } from '../src/engine/gpu/shaders/great-cave.wgsl.ts';

const SHARES_OF_INWARD = /mix\([^;]*roots\.inward\.w\)/;

test('the mist over the grass of the caves is mixed by a share, so no colour goes below black and is taken for the open door', () => {
  assert.match(CAVE_WEATHER.light, SHARES_OF_INWARD);
  const open = meadowFrame({ up: [0, 1, 0], inward: [0, 0, 1] }).inward[3]!;
  assert.ok(open >= 0 && open <= 1, `the share is ${open}`);
});

test('where no light reaches, the caves are all but black', () => {
  const { colour, gain } = FAR_CAVE_LOOK.moss;
  const without = [...CAVE_LAWN.glow.map((ink) => ink * CAVE_LAWN.dim), ...colour.map((ink) => ink * gain), ...GREAT_CAVE_LOOK.mist.dark];
  assert.ok(Math.max(...without) < 0.03, `light without a source reaches ${Math.max(...without).toFixed(3)}`);
});
