/** @central The instruments of the music are blends and never one bare tone, a harder note is brighter, and the textures loop without a seam. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { intensityOf } from '../src/app/audio/music/blend.ts';
import { GRAINS, type Texture, textureOf } from '../src/app/audio/music/grains.ts';
import { overtonesOf, WAVE_SHAPES, warmed, type Shape } from '../src/app/audio/music/shapes.ts';
import { INSTRUMENTS } from '../src/app/audio/music/timbres.ts';
import { RESTED_MOOD } from '../src/engine/music/index.ts';

const RATE = 12000;

test('every instrument is a blend with a body an octave below its melody', () => {
  Object.entries(INSTRUMENTS).forEach(([name, { layers, filter }]) => {
    assert.ok(layers.length >= 2, name);
    assert.ok(layers.some(({ octave }) => octave === -1), name);
    assert.ok(layers.some(({ kind }) => kind !== 'grains'), `${name} would be silent until its textures are ready`);
    assert.ok(filter.rests > 1 && filter.opens > 0, name);
  });
});

test('no shape is a bare tone', () => {
  (Object.keys(WAVE_SHAPES) as Shape[]).forEach((shape) => assert.ok(overtonesOf(shape).slice(2).some((share) => share > 0.02), shape));
});

test('a harder note is brighter, a tired being plays duller', () => {
  const soft = intensityOf({ strength: 0.3, mood: RESTED_MOOD });
  const hard = intensityOf({ strength: 0.9, mood: RESTED_MOOD });
  assert.ok(hard > 2 * soft);
  assert.ok(intensityOf({ strength: 0.9, mood: { ...RESTED_MOOD, tiredness: 1 } }) < hard);
});

test('a driven circuit leaves quiet sound alone and holds loud sound back without a corner', () => {
  assert.ok(Math.abs(warmed(0.01, 6) - 0.01) < 1e-4);
  assert.ok(warmed(1, 6) < 0.2);
  for (let value = -1; value < 1; value += 0.01) assert.ok(warmed(value + 0.01, 6) > warmed(value, 6));
});

test('every texture is the same each time, equally loud, and loops without a seam', () => {
  (Object.keys(GRAINS.textures) as Texture[]).forEach((texture) => {
    const [left, right] = textureOf(RATE, texture, 3);
    assert.deepEqual(textureOf(RATE, texture, 3)[0].slice(0, 50), left.slice(0, 50));
    const energy = [left, right].flatMap((side) => [...side]).reduce((sum, value) => sum + value * value, 0) / (2 * left.length);
    assert.ok(Math.abs(Math.sqrt(energy) - GRAINS.level) < 1e-3, texture);
    const steps = left.map((value, index) => Math.abs(value - left[(index + 1) % left.length]!));
    assert.ok(steps.at(-1)! <= Math.max(...steps.slice(0, -1)), texture);
  });
});
