/** @central A giant is heavy but discreet: heard from far off, never louder than what is near, fading and dulling smoothly with distance. In water it comes down like a felled tree and sheds a cascade. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAR_SOUND, farHertz, farLoudness } from '../src/app/audio/far-sound.ts';
import { bubbleHertz } from '../src/app/audio/bubbles.ts';
import { cascade, lakeCrash } from '../src/app/audio/lake-crash.ts';
import { GIANT_GROUNDS, GIANT_VOICE } from '../src/app/audio/giant-voice.ts';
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

test('In a lake a foot is a deep push first, then noise that swells with the wave, and never a slap', () => {
  const { push, swells, gulps } = lakeCrash(1.5, createRng(5));
  assert.ok(push.hertz < 70 && push.fallsTo < 30 && push.rises >= 0.1);
  assert.ok(swells.every(({ rises, hertz, opensTo, closesTo }) => rises >= 0.4 && opensTo > hertz * 3 && closesTo < opensTo / 3));
  swells.slice(1).forEach((swell, index) => assert.ok(swell.at > swells[index]!.at && swell.level < swells[index]!.level && swell.opensTo < swells[index]!.opensTo));
  assert.ok(gulps.every(({ radius }) => bubbleHertz(radius) < 140));
  assert.ok(Math.max(...swells.map(({ at, rises, seconds }) => at + rises + seconds)) > 4, 'the lake settles too soon');
});

test('A deeper step crashes harder', () => {
  const [shallow, deep] = [0.1, 1.5].map((depth) => lakeCrash(depth, createRng(5)));
  assert.ok(deep!.push.level > shallow!.push.level * 1.5);
  assert.ok(deep!.gulps.length > shallow!.gulps.length);
});

test('The cascade thins to single drips: hiss goes first, then the rush, and the drips stay longest', () => {
  const [full, late] = [cascade(1), cascade(0.1)];
  assert.ok(late.hiss / full.hiss < late.rush / full.rush && late.rush / full.rush < late.drips / full.drips);
  assert.deepEqual(cascade(0), { rush: 0, hiss: 0, drips: 0 });
});
