/** @central A giant is heavy but discreet: heard from far off, never louder than what is near, fading and dulling smoothly with distance, and splashing by how deep it steps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAR_SOUND, farHertz, farLoudness } from '../src/app/audio/far-sound.ts';
import { footSplash, GIANT_GROUNDS, GIANT_VOICE } from '../src/app/audio/giant-voice.ts';
import { createRng } from '../src/engine/rng/index.ts';

const EVERY_METRE = Array.from({ length: 700 }, (_, metre) => metre);

test('A far sound only softens and dulls on the way out, without a step, and ends in silence', () => {
  for (const metres of EVERY_METRE) {
    assert.ok(farLoudness(metres + 1) <= farLoudness(metres));
    assert.ok(farLoudness(metres) - farLoudness(metres + 1) < 0.03, `loudness drops at ${metres} m`);
    assert.ok(farHertz(metres + 1) < farHertz(metres));
  }
  assert.equal(farLoudness(0), 1);
  assert.equal(farLoudness(FAR_SOUND.silentMetres), 0);
});

test('A giant is still heard across a valley, but as a murmur', () => {
  assert.ok(farLoudness(250) > 0.1 && farLoudness(250) < 0.25);
});

test('A footfall swells instead of banging, and lifting is quieter than landing', () => {
  assert.ok(GIANT_VOICE.attackSeconds >= 0.03);
  assert.ok(GIANT_VOICE.liftShare < 0.3);
  assert.ok(Object.values(GIANT_GROUNDS).every(({ level }) => level < GIANT_VOICE.thudLevel / 4));
});

test('A deeper step throws up more and larger bubbles, and only a landing foot slaps', () => {
  const splash = (kind: 'lands' | 'lifts', waterDepth: number): ReturnType<typeof footSplash> => footSplash({ kind, waterDepth, at: [0, 0, 0], ground: 'sand' }, createRng(5));
  assert.ok(splash('lands', 1.5).bubbles.length > splash('lands', 0.1).bubbles.length * 2);
  assert.ok(splash('lands', 1.5).slap!.level > splash('lands', 0.1).slap!.level);
  assert.equal(splash('lifts', 1).slap, null);
});
