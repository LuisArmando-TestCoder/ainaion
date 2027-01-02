/** @central The chimes of the snow stay in tune with every song, come often enough to be a shimmer and never all at once, and are far fainter than the chimes of the temple. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHIME_VOICE } from '../src/app/audio/chime-voice.ts';
import { chimesPerSecond, restBetween, SNOW_CHIMES, snowChimePitches, softness } from '../src/app/audio/snow-chime-voice.ts';
import { classOf, hertzOf } from '../src/engine/music/index.ts';
import { type SongName, SONGS } from '../src/game/songs.ts';
import { createRng } from '../src/engine/rng/rng.ts';

test('whatever song plays, the chimes ring only its notes, and above the tubes of the temple', () => {
  for (const song of Object.keys(SONGS) as SongName[]) {
    const pitches = snowChimePitches(song);
    assert.ok(pitches.length >= 4, `${song} has ${pitches.length} chimes`);
    pitches.forEach((pitch) => {
      assert.ok(SONGS[song].scale.includes(classOf(pitch)), `${classOf(pitch)} is foreign to ${song}`);
      assert.ok(hertzOf(pitch) > CHIME_VOICE.lowestHertz * 2 && hertzOf(pitch) * SNOW_CHIMES.overtones[1][0] < 20000);
    });
  }
});

test('more snow and more wind ring more chimes, and no snow rings none', () => {
  assert.equal(chimesPerSecond(0, 20), 0);
  assert.ok(chimesPerSecond(1, 0) > chimesPerSecond(0.5, 0));
  assert.ok(chimesPerSecond(1, 12) > chimesPerSecond(1, 0));
});

test('they are scattered unevenly, at the rate that was asked for', () => {
  const random = createRng(3);
  const rests = Array.from({ length: 4000 }, () => restBetween(random, 5));
  const mean = rests.reduce((sum, rest) => sum + rest, 0) / rests.length;
  assert.ok(Math.abs(mean - 0.2) < 0.02);
  assert.ok(rests.every((rest) => Number.isFinite(rest) && rest >= 0));
});

test('the higher a chime, the softer: at least 6 dB for each octave', () => {
  const octaves = [0, 12, 24].map((above) => softness(hertzOf(SNOW_CHIMES.lowestPitch + above)));
  assert.equal(octaves[0], 1);
  assert.ok(octaves[1]! <= octaves[0]! / 2 && octaves[2]! <= octaves[1]! / 2);
});

test('one chime is much fainter than one tube of the temple', () => {
  assert.ok(SNOW_CHIMES.level < CHIME_VOICE.level / 3);
});
