/** @central Proves the motion of swaying things fits the spare channel exactly, and that the settle pass follows it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SETTLE_WGSL } from '../src/engine/gpu/shaders/finish.wgsl.ts';
import { FLOWER_LAYOUT } from '../src/engine/gpu/flower-pass.ts';
import { flowerDrawWgsl } from '../src/engine/gpu/shaders/flower.wgsl.ts';
import { forestDrawWgsl } from '../src/engine/gpu/shaders/forest.wgsl.ts';
import { grassDrawWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { SWAY_MOTION } from '../src/engine/gpu/shaders/sway-motion.wgsl.ts';
import { GRASS_LAYERS, layoutOf } from '../src/engine/world/grass-field.ts';

const HALF_FLOAT_STEPS_FROM_ONE_TO_TWO = 1024;

test('every step of motion is its own number in a half float, and none reaches two', () => {
  assert.equal(SWAY_MOTION.parts, HALF_FLOAT_STEPS_FROM_ONE_TO_TWO);
  assert.ok(SWAY_MOTION.steps ** 2 < SWAY_MOTION.parts);
  assert.equal(SWAY_MOTION.steps % 2, 1);
});

test('grass, flowers and leaves mark how they moved, and the settle pass reads it', () => {
  for (const source of [grassDrawWgsl(1, layoutOf(GRASS_LAYERS[0]!)), flowerDrawWgsl(1, FLOWER_LAYOUT), forestDrawWgsl(1)]) assert.match(source, /return vec4f\(.*motionMark\(in\.moved\)\)/);
  assert.match(SETTLE_WGSL, /markedMotion\(/);
});
