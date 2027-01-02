/** @central The rules O gave for the music, as facts that must hold for every song: everything counts in four, a phrase sounds four times, only high notes make phrases, nothing starts off the grid of its section, no drum sounds outside the ship and the white giant, brass waits for the moments that matter and sinks before the middle voice sings, whales and music share one tuning, and one song becomes the next through shared notes and crossing rhythms. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barSeconds, brassSwell, classOf, colourCents, comesHome, CONDUCTOR, createConductor, type Emotion, EMOTIONS, endlessShare, FOUR, hertzOf, type Hours, type Mood, NO_SWELLS, paceBeside, placeOfBar, phraseFor, RESTED_MOOD, rubatoAt, RUBATO_SECONDS, rungsAlong, SCORE, scoreBar, sharedNotes, stepMood, sway, type Swells, TICKS, ticksOf, voicing } from '../src/engine/music/index.ts';
import { type Conducted, type Listening, QUIET, type TimedNote } from '../src/game/told.ts';
import { GIANT_SONGS, LAND_SONGS, SHIP_SONGS, SONG_NAMES, type SongName, SONGS } from '../src/game/songs.ts';
import { WHALE_CHOIR } from '../src/app/audio/whale-choir.ts';
import { createRng } from '../src/engine/rng/index.ts';
import { handsOf, rockingAt, rockingCurve, VIBRATO } from '../src/app/audio/music/vibrato.ts';
import { airiness, glidingPitch, middleSwell, VOICES } from '../src/app/audio/music/voices.ts';
import { cloudedShares } from '../src/app/audio/music/blend.ts';
import { INSTRUMENTS } from '../src/app/audio/music/timbres.ts';
import { mixFor, swellsFor, worldFor } from '../src/app/audio/music/mix.ts';

const MOODS: readonly Mood[] = [RESTED_MOOD, { energy: 1, tiredness: 0, calm: 0 }, { energy: 0.6, tiredness: 0.8, calm: 0 }, { energy: 0, tiredness: 1, calm: 0 }];
const BARS = Array.from({ length: 128 }, (_, bar) => bar);
const isPhrased = (name: SongName): boolean => !SONGS[name].isLedByDrone;
const everyBar = (check: (name: SongName, bar: number, mood: Mood) => void): void => SONG_NAMES.forEach((name) => MOODS.forEach((mood) => BARS.forEach((bar) => check(name, bar, mood))));

test('every phrase sounds exactly four times, and only its loudness changes', () => {
  everyBar((name, bar, mood) => {
    if (!isPhrased(name)) return;
    const { repeat } = placeOfBar(bar);
    const phrase = (at: number): string => JSON.stringify(scoreBar(SONGS[name], at, mood).filter(({ voice }) => voice === 'high' || voice === 'arpeggio').map(({ tick, pitches }) => [tick, pitches]));
    assert.equal(phrase(bar), phrase(bar - repeat), `${name}, bar ${bar}`);
    assert.notEqual(phrase(bar), '[]');
  });
});

test('the first theme comes back in every round of four, and where home waits for the round only its last note differs', () => {
  LAND_SONGS.forEach((name) => {
    const theme = (number: number): string => JSON.stringify(Array.from({ length: FOUR * FOUR }, (_, bar) => scoreBar(SONGS[name], number * FOUR * FOUR + bar, { energy: 0, tiredness: 1, calm: 0 }).filter(({ voice }) => voice === 'high')));
    const melody = (number: number): readonly number[] => Array.from({ length: FOUR }, (_, group) => phraseFor(SONGS[name], (number * FOUR + group) * FOUR, { energy: 0, tiredness: 1, calm: 0 }).map(({ pitch }) => pitch)).flat();
    assert.equal(theme(1), theme(0), name);
    assert.notEqual(theme(2), theme(0), name);
    if (EMOTIONS[SONGS[name].feels].resolves === 'round') assert.deepEqual(melody(3).slice(0, -1), melody(0).slice(0, -1), name);
    else assert.equal(theme(3), theme(0), name);
  });
});

test('nothing starts off the finest grid of its section, and no grid is finer than 64', () => {
  everyBar((name, bar, mood) => {
    const { finest } = SONGS[name].sections[placeOfBar(bar).group]!;
    assert.ok(finest <= 64);
    scoreBar(SONGS[name], bar, mood).filter(({ voice }) => voice === 'high' || voice === 'middle' || voice === 'arpeggio').forEach(({ tick, voice }) => {
      const arpeggio = SONGS[name].machine?.arpeggio[placeOfBar(bar).group];
      assert.equal(tick % ticksOf(voice === 'arpeggio' && arpeggio ? arpeggio : finest), 0, `${name}, ${voice} at tick ${tick}`);
    });
  });
});

const DRUMS: readonly string[] = ['kick', 'snare', 'hat', 'bass'];
const GREAT: Swells = { power: 1, choir: 1, isSlow: false };

test('drums belong to the ship and the white giant alone, and nothing on land strikes faster than a string', () => {
  LAND_SONGS.forEach((name) => {
    BARS.forEach((bar) => assert.ok(scoreBar(SONGS[name], bar, RESTED_MOOD, GREAT).every(({ voice }) => !DRUMS.includes(voice)), name));
    assert.ok(INSTRUMENTS[SONGS[name].timbre].attack >= 0.006, name);
  });
  [...GIANT_SONGS, 'ship-hyperdrive' as const].forEach((name) => ['kick', 'snare', 'hat'].forEach((drum) => assert.ok(BARS.some((bar) => scoreBar(SONGS[name], bar, RESTED_MOOD).some(({ voice }) => voice === drum)), `${name}: ${drum}`)));
});

test('brass sounds only when the moment has power, and grows with it', () => {
  const brassAt = (power: number): readonly number[] => BARS.flatMap((bar) => scoreBar(SONGS.meadow, bar, RESTED_MOOD, { ...NO_SWELLS, power }).filter(({ voice }) => voice === 'brass').map(({ strength }) => strength));
  everyBar((name, bar, mood) => assert.ok(scoreBar(SONGS[name], bar, mood).every(({ voice }) => voice !== 'brass'), name));
  assert.equal(brassAt(0.3).length, BARS.length / FOUR);
  assert.equal(brassAt(1).length, BARS.length);
  assert.ok(brassAt(0.5)[0]! > brassAt(0.2)[0]!);
});

test('the choir is full at dawn, silent at noon, lower and slower at dusk, and midnight is darker', () => {
  const hour = (name: keyof Hours): Hours => ({ dawn: 0, noon: 0, dusk: 0, midnight: 0, [name]: 1 });
  const choir = (name: keyof Hours) => BARS.flatMap((bar) => scoreBar(SONGS.sanctuary, bar, RESTED_MOOD, swellsFor({ hours: hour(name), power: 0 })).filter(({ voice }) => voice === 'choir'));
  assert.equal(choir('noon').length, 0);
  assert.ok(choir('dawn')[0]!.strength > choir('dusk')[0]!.strength);
  assert.ok(choir('dusk')[0]!.ticks > choir('dawn')[0]!.ticks);
  assert.ok(mixFor({ ...QUIET, hours: hour('midnight') }, RESTED_MOOD).wholeHertz < mixFor({ ...QUIET, hours: hour('dawn') }, RESTED_MOOD).wholeHertz / 3);
  assert.ok(mixFor({ ...QUIET, wind: 1 }, RESTED_MOOD).level > mixFor(QUIET, RESTED_MOOD).level);
});

test('in the gallery only steps remain, and with the camera far above only the music', () => {
  assert.deepEqual(worldFor({ ...QUIET, hush: 1 }), { world: 0, air: 0, steps: 1 });
  assert.deepEqual(worldFor({ ...QUIET, rise: 1 }), { world: 0, air: 0, steps: 0 });
  assert.deepEqual(worldFor(QUIET), { world: 1, air: 1, steps: 1 });
});

test('the world reaches the music slowly: no value moves far in one frame', () => {
  const heard: Listening = { ...QUIET, power: 1, gaze: 1, wind: 1, silence: 1, tempo: 1.3 };
  let now = QUIET;
  for (let frame = 0; frame < 600; frame++) {
    const next = sway(now, heard, 1 / 60);
    assert.ok(Math.abs(next.power - now.power) < 0.04 && Math.abs(next.gaze - now.gaze) < 0.01 && Math.abs(next.tempo - now.tempo) < 0.003);
    now = next;
  }
  assert.ok(now.power > 0.99 && now.tempo > 1.29);
});

test('the kick pushes the bass down in hyperdrive only', () => {
  SONG_NAMES.forEach((name) => assert.equal((SONGS[name].machine?.ducks ?? 0) > 0, name === 'ship-hyperdrive', name));
});

test('phrases are high: every note of them is at least the A of 440 Hz', () => {
  everyBar((name, bar, mood) => scoreBar(SONGS[name], bar, mood).filter(({ voice }) => voice === 'high').forEach(({ pitches }) => assert.ok(hertzOf(pitches[0]!) >= 440, name)));
});

test('the middle voice sings only between phrases, on notes of the song, while the brass is down', () => {
  let sung = 0;
  SONG_NAMES.forEach((name) =>
    BARS.forEach((bar) => {
      const notes = scoreBar(SONGS[name], bar, RESTED_MOOD);
      const lastHigh = Math.max(...notes.filter(({ voice }) => voice === 'high').map(({ tick }) => tick));
      notes.filter(({ voice }) => voice === 'middle').forEach(({ tick, ticks, pitches }) => {
        sung += 1;
        assert.ok(tick > lastHigh && tick + ticks <= TICKS, name);
        assert.ok(pitches.every((pitch) => SONGS[name].scale.includes(classOf(pitch))), name);
        assert.ok(brassSwell((placeOfBar(bar).repeat * TICKS + tick) / (FOUR * TICKS)) < 0.5);
      });
    }),
  );
  assert.ok(sung > 200);
  LAND_SONGS.filter((name) => name !== 'white-room' && name !== 'sunrise' && isPhrased(name)).forEach((name) => assert.ok(BARS.some((bar) => scoreBar(SONGS[name], bar, RESTED_MOOD).some(({ voice }) => voice === 'middle')), name));
});

test('the middle voice glides but rests on true notes, and enters and leaves in silence', () => {
  const notes = [220, 247.5, 275];
  [0, 0.5, 1].forEach((share, index) => assert.ok(Math.abs(glidingPitch(notes, share) - notes[index]!) < 1e-9));
  assert.ok(Math.abs(glidingPitch(notes, 0.12) - 220) < 1e-9);
  assert.equal(middleSwell(0), 0);
  assert.equal(middleSwell(1), 0);
});

test('the brass begins and ends in silence and swells without a jump', () => {
  assert.ok(brassSwell(0) < 1e-9 && brassSwell(1) < 1e-9);
  assert.ok(brassSwell(SCORE.brass.peakAt) > 0.99);
  for (let share = 0.01; share <= 1; share += 0.01) assert.ok(Math.abs(brassSwell(share) - brassSwell(share - 0.01)) < 0.08);
});

test('the music is tuned like the whales, and its chords do not beat', () => {
  assert.equal(hertzOf(0), WHALE_CHOIR.rootHertz);
  (['A', 'B', 'C#', 'E', 'F#'] as const).forEach((note, index) => assert.ok(Math.abs(hertzOf(voicing([note], 0, 0)[0]!) - WHALE_CHOIR.rootHertz * WHALE_CHOIR.scale[index]!) < 1e-9, note));
  const pure = [1, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 3 / 2, 8 / 5, 5 / 3, 16 / 9, 9 / 5, 15 / 8];
  SONG_NAMES.forEach((name) => SONGS[name].harmonies.forEach((harmony) => {
    assert.ok(harmony.every((note) => (SONGS[name].scale as readonly string[]).includes(note)), name);
    const tones = voicing(harmony, SCORE.brass.from, SCORE.brass.apart).map(hertzOf);
    tones.forEach((high, index) => tones.slice(0, index).forEach((low) => {
      const ratio = high / low / 2 ** Math.floor(Math.log2(high / low + 1e-9));
      assert.ok(pure.some((one) => Math.abs(ratio - one) < 1e-6), `${name}: ${ratio}`);
    }));
  }));
});

test('any two songs share at least two notes to cross on, and never the same pace', () => {
  SONG_NAMES.forEach((one) => SONG_NAMES.filter((other) => other !== one).forEach((other) => {
    assert.ok(sharedNotes(SONGS[one].scale, SONGS[other].scale).length >= 2, `${one} and ${other}`);
    SONGS[one].paces.forEach((pace) => assert.notEqual(paceBeside(SONGS[other], pace), pace));
  }));
});

interface Played {
  readonly notes: readonly TimedNote[];
  readonly frames: readonly (Conducted & { readonly now: number })[];
}

function play(until: number, wantedAt: (now: number) => SongName, step = 1 / 30): Played {
  const conductor = createConductor(SONGS);
  const frames: (Conducted & { now: number })[] = [];
  for (let now = 0; now < until; now += step) frames.push({ now, ...conductor.step(now, wantedAt(now), RESTED_MOOD) });
  return { notes: frames.flatMap(({ notes }) => notes), frames };
}

test('no voice is ever asked to play a chord without a note, whichever song passes into whichever', () => {
  const names = Object.keys(SONGS) as SongName[];
  const powers = [SCORE.power.least, 1].map((power) => ({ power, choir: 1, isSlow: false }));
  names.forEach((from) =>
    names.forEach((to) => {
      const bridge = sharedNotes(SONGS[from].scale, SONGS[to].scale);
      powers.forEach((swells) =>
        Array.from({ length: 4 * FOUR }, (_, bar) => scoreBar(SONGS[from], bar, RESTED_MOOD, swells, bridge)).flat().forEach(({ voice, pitches }) => {
          assert.ok(pitches.length > 0 && pitches.every(Number.isFinite), `${voice} of ${from} on its way to ${to} plays [${pitches.join(', ')}]`);
        }),
      );
    }),
  );
});

test('one song becomes the next: both sound at crossing paces on shared notes, then the old one thins out and ends', () => {
  const { notes, frames } = play(120, (now) => (now < 40 ? 'meadow' : 'dunes'));
  const both = frames.filter(({ parts }) => parts.length === 2);
  assert.ok(both.length > 0);
  both.forEach(({ parts: [old, young] }) => assert.notEqual(old!.pace, young!.pace));
  const [from, to] = [both[0]!.now, both.at(-1)!.now];
  assert.ok(from >= 40 + CONDUCTOR.settlesSeconds && from < 50 && to - from > 10, `both sounded from ${from.toFixed(1)} to ${to.toFixed(1)} s`);
  const shared = sharedNotes(SONGS.meadow.scale, SONGS.dunes.scale);
  const enters = Math.min(...notes.filter(({ song }) => song === 'dunes').map(({ at }) => at));
  const crossing = notes.filter(({ at, voice }) => at >= enters && at < to && (voice === 'high' || voice === 'middle'));
  assert.ok(crossing.some(({ song }) => song === 'meadow') && crossing.some(({ song }) => song === 'dunes'));
  crossing.forEach(({ pitches }) => pitches.forEach((pitch) => assert.ok(shared.includes(classOf(pitch)))));
  assert.ok(notes.every(({ song, at }) => song !== 'meadow' || at <= to + 0.5));
  const oldNotes = (start: number, end: number): number => notes.filter(({ song, voice, at }) => song === 'meadow' && voice === 'high' && at >= start && at < end).length;
  const middle = (enters + to) / 2;
  assert.ok(oldNotes(middle, to) < oldNotes(enters, middle));
});

test('a place he only brushes past changes nothing, and the hyperdrive does not wait', () => {
  assert.ok(play(40, (now) => (now > 10 && now < 12 ? 'snow' : 'meadow')).notes.every(({ song }) => song === 'meadow'));
  const { notes } = play(60, (now) => (now < 30 ? 'ship-space' : 'ship-hyperdrive'));
  const first = Math.min(...notes.filter(({ song }) => song === 'ship-hyperdrive').map(({ at }) => at));
  assert.ok(first - 30 < barSeconds(3) + 0.5, `the hyperdrive began after ${(first - 30).toFixed(1)} s`);
});

test('no more than two songs ever sound, notes are never late, and a long pause does not pile notes up', () => {
  const songs: readonly SongName[] = SONG_NAMES;
  const { frames } = play(400, (now) => songs[Math.floor(now / 7) % songs.length]!);
  frames.forEach(({ now, parts, notes }) => {
    assert.ok(parts.length <= 2);
    notes.forEach(({ at }) => assert.ok(at >= now - 1e-6));
  });
  const conductor = createConductor(SONGS);
  conductor.step(0, 'water', RESTED_MOOD);
  conductor.step(1, 'water', RESTED_MOOD);
  assert.ok(conductor.step(600, 'water', RESTED_MOOD).notes.length < 20);
});

test('tiredness gathers while he breathes hard, stays after he stops, and leaves with rest', () => {
  let mood = RESTED_MOOD;
  const live = (seconds: number, breathsPerMinute: number): number => {
    for (let at = 0; at < seconds; at += 1 / 60) mood = stepMood(mood, { ...QUIET, pace: 0, breathsPerMinute }, 1 / 60);
    return mood.tiredness;
  };
  const spent = live(60, 47);
  assert.ok(spent > 0.9);
  assert.ok(live(10, 14) > 0.6);
  assert.ok(live(180, 14) < 0.05);
  assert.ok(scoreBar(SONGS.sky, 8, { energy: 0, tiredness: 1, calm: 0 }).length < scoreBar(SONGS.sky, 8, RESTED_MOOD).length);
});

test('a whale takes the middle to itself, the Wendigo makes the music quieter, and the great temple silences it', () => {
  const open = mixFor(QUIET, RESTED_MOOD);
  assert.equal(mixFor({ ...QUIET, whales: 1 }, RESTED_MOOD).levels.middle, 0);
  const feared = mixFor({ ...QUIET, dread: 1 }, RESTED_MOOD);
  assert.ok(feared.levels.high < open.levels.high && feared.levels.brass < open.levels.brass && feared.highHertz < open.highHertz);
  assert.ok(feared.level <= open.level);
  assert.equal(mixFor({ ...QUIET, silence: 1 }, RESTED_MOOD).level, 0);
  const attack = INSTRUMENTS[SONGS.wendigo.timbre].attack;
  assert.ok(attack >= 0.4, `the Wendigo's notes arrive in ${attack} s`);
});

test('phrases are shaped like melodies: they arch or fall, walk by small steps and turn back after a leap', () => {
  const random = createRng(5);
  const lines = Array.from({ length: 3000 }, (_, index) => rungsAlong(5, EMOTIONS[LAND_SONGS.map((name) => SONGS[name].feels)[index % LAND_SONGS.length]!], random));
  const steps = lines.flatMap((line) => line.slice(1).map((rung, index) => Math.abs(rung - line[index]!)));
  assert.ok(steps.filter((step) => step <= 2).length / steps.length > 0.85);
  assert.ok(steps.every((step) => step <= 3));
  const isArch = (line: readonly number[]): boolean => Math.max(...line.slice(1, -1)) > Math.max(line[0]!, line.at(-1)!);
  const isFall = (line: readonly number[]): boolean => line[0]! > line.at(-1)! && line[0] === Math.max(...line);
  const isValley = (line: readonly number[]): boolean => Math.min(...line.slice(1, -1)) < Math.min(line[0]!, line.at(-1)!);
  assert.ok(lines.filter((line) => isArch(line) || isFall(line)).length / lines.length > 0.6);
  assert.ok(lines.filter(isArch).length > lines.filter(isValley).length);
  const leaps = lines.flatMap((line) => line.slice(2).flatMap((rung, index) => (Math.abs(line[index + 1]! - line[index]!) === 3 ? [Math.sign(rung - line[index + 1]!) === -Math.sign(line[index + 1]! - line[index]!)] : [])));
  assert.ok(leaps.length > 100 && leaps.filter(Boolean).length / leaps.length > 0.8);
});

test('a phrase comes home as late as its feeling asks, and until then it ends open', () => {
  const homes: Readonly<Record<(typeof EMOTIONS)[Emotion]['resolves'], number>> = { answer: 8, theme: 4, round: 1, never: 0 };
  LAND_SONGS.forEach((name) => {
    const groups = Array.from({ length: 16 }, (_, group) => group * FOUR);
    assert.equal(groups.filter((bar) => comesHome(SONGS[name], bar)).length, homes[EMOTIONS[SONGS[name].feels].resolves], name);
    groups.forEach((bar) => {
      const [root, ...others] = SONGS[name].harmonies[placeOfBar(bar).groupsPlayed % 2]!;
      const last = phraseFor(SONGS[name], bar, RESTED_MOOD).find(({ isLast }) => isLast)!;
      if (comesHome(SONGS[name], bar)) assert.equal(classOf(last.pitch), root, name);
      else if (others.some((note) => note !== root)) assert.notEqual(classOf(last.pitch), root, name);
    });
  });
});

test('when an answer is held back, the voice in the middle brings the home note, except in dread', () => {
  const restsAtHome = (name: SongName): readonly boolean[] =>
    BARS.filter((bar) => placeOfBar(bar).group % 2 === 1 && !comesHome(SONGS[name], bar)).flatMap((bar) =>
      scoreBar(SONGS[name], bar, RESTED_MOOD).filter(({ voice }) => voice === 'middle').map(({ pitches }) => classOf(pitches.at(-1)!) === SONGS[name].harmonies[placeOfBar(bar).groupsPlayed % 2]![0]));
  assert.ok(restsAtHome('dunes').length > 0 && restsAtHome('dunes').every(Boolean));
  assert.ok(restsAtHome('wendigo').length > 0 && !restsAtHome('wendigo').some(Boolean));
});

test('every feeling is heard somewhere, and joy ranges wider than sadness', () => {
  (Object.keys(EMOTIONS) as Emotion[]).forEach((emotion) => assert.ok(SONG_NAMES.some((name) => SONGS[name].feels === emotion), emotion));
  assert.ok(EMOTIONS.joy.reach[0] >= EMOTIONS.solitude.reach[1]);
  Object.values(EMOTIONS).forEach(({ contours }) => assert.ok(Math.abs(Object.values(contours).reduce((sum, share) => sum + share, 0) - 1) < 1e-9));
});

test('the shadow is the same melody four times slower and lower, once in every group, and never deep bass', () => {
  const sameNote = (one: number, other: number): boolean => classOf(one) === classOf(other);
  SONG_NAMES.filter((name) => isPhrased(name) && EMOTIONS[SONGS[name].feels].shadow > 0).forEach((name) =>
    BARS.filter((bar) => bar % FOUR === 0).forEach((bar) => {
      const melody = phraseFor(SONGS[name], bar, { energy: 0, tiredness: 1, calm: 0 });
      const shadow = Array.from({ length: FOUR }, (_, repeat) => scoreBar(SONGS[name], bar + repeat, { energy: 0, tiredness: 1, calm: 0 }).filter(({ voice }) => voice === 'shadow').map(({ tick, pitches }) => ({ tick: repeat * TICKS + tick, pitch: pitches[0] }))).flat();
      assert.deepEqual(shadow.map(({ tick }) => tick), melody.map(({ tick }) => tick * FOUR), name);
      shadow.forEach(({ pitch }, index) => assert.ok(sameNote(pitch, melody[index]!.pitch) && hertzOf(pitch) >= 140 && hertzOf(pitch) < 294, name));
    }),
  );
});

test('the endless line only ever climbs in awe and falls in dread, has no seam, and leaves a breath at the end of every answer', () => {
  const lineOf = (name: SongName): readonly (readonly number[])[] => BARS.flatMap((bar) => scoreBar(SONGS[name], bar, RESTED_MOOD).filter(({ voice }) => voice === 'endless').map(({ pitches }) => pitches));
  const heardAt = (pitches: readonly number[]): number => {
    const weights = pitches.map(endlessShare);
    return pitches.reduce((sum, pitch, index) => sum + pitch * weights[index]!, 0) / weights.reduce((sum, weight) => sum + weight, 0);
  };
  ([['sunrise', 1], ['wendigo', -1]] as const).forEach(([name, way]) => {
    const line = lineOf(name);
    line.slice(1).forEach((pitches, index) => {
      const moved = (((way * (pitches[0]! - line[index]![0]!)) % 12) + 12) % 12;
      assert.ok(moved > 0 && moved <= 4, `${name} moved ${moved}`);
      assert.ok(Math.abs(heardAt(pitches) - heardAt(line[index]!)) < 7, name);
    });
    BARS.filter((bar) => bar % 8 === 7).forEach((bar) => assert.ok(scoreBar(SONGS[name], bar, RESTED_MOOD).every(({ voice }) => voice !== 'endless')));
  });
  assert.ok(endlessShare(SCORE.endless.from) < 1e-9 && endlessShare(SCORE.endless.from + 12 * SCORE.endless.octaves) < 1e-9);
  assert.equal(lineOf('meadow').length, 0);
});

test('a phrase played backwards mirrors its rhythm in time', () => {
  const [plain, backwards] = (['plain', 'backwards'] as const).map((turn) => {
    const { sections } = SONGS['cave-spores'];
    const section = { ...sections[0], turn, ornaments: 0 };
    return phraseFor({ ...SONGS['cave-spores'], sections: [section, section, section, section] }, 0, RESTED_MOOD).map(({ tick }) => tick);
  }) as [number[], number[]];
  assert.deepEqual(backwards, plain.map((tick) => plain.at(-1)! - tick).reverse());
});

test('only passing notes of the melody lean between the keys, by little more than a quarter tone, and never while two songs cross', () => {
  let leaning = 0;
  SONG_NAMES.forEach((name) => BARS.forEach((bar) => {
    const harmony = SONGS[name].harmonies[placeOfBar(bar).groupsPlayed % 2]!;
    phraseFor(SONGS[name], bar, RESTED_MOOD).forEach(({ pitch, leansCents = 0 }) => {
      if (harmony.includes(classOf(pitch))) assert.equal(leansCents, 0, name);
      assert.ok(Math.abs(leansCents) < 75, `${name}: ${leansCents}`);
      leaning += leansCents === 0 ? 0 : 1;
    });
    assert.ok(phraseFor(SONGS[name], bar, RESTED_MOOD, SONGS[name].scale).every(({ leansCents }) => leansCents === 0));
  }));
  assert.ok(leaning > 100);
  assert.ok(Math.abs(hertzOf(10) * 2 ** (colourCents('seventh', 10, 0) / 1200) / hertzOf(0) - 7 / 4) < 1e-9);
});

test('the tempo breathes by less than a tenth and returns to its own speed', () => {
  Object.values(EMOTIONS).forEach(({ rubato }) => {
    const speeds = Array.from({ length: 64 }, (_, index) => rubatoAt(rubato, (index * RUBATO_SECONDS) / 64));
    assert.ok(speeds.every((speed) => Math.abs(speed - 1) < 0.1));
    assert.ok(Math.abs(speeds.reduce((sum, speed) => sum + speed, 0) / 64 - 1) < 1e-9);
  });
});

test('an instrument that turns into a cloud stays as loud as it was', () => {
  Object.values(INSTRUMENTS).forEach(({ layers }) => [0, 0.5, 1].forEach((cloud) => {
    const sum = (shares: readonly number[]): number => shares.reduce((total, share) => total + share, 0);
    assert.ok(Math.abs(sum(cloudedShares(layers, cloud)) - sum(layers.map(({ share }) => share))) < 1e-9);
  }));
});

test('a sliding note starts below its place and has arrived within a quarter of a second', () => {
  const [hand] = handsOf(1, createRng(3));
  const curve = rockingCurve(hand!, undefined, 2, 90);
  assert.ok(Math.abs(curve[0]! + 90) < 1e-3 && Math.abs(curve[Math.ceil(0.25 * VIBRATO.pointsPerSecond)]!) < 1e-3);
});

test('vibrato opens or closes a phrase and never touches the notes between', () => {
  LAND_SONGS.forEach((name) => BARS.forEach((bar) => {
    const phrase = scoreBar(SONGS[name], bar, RESTED_MOOD).filter(({ voice }) => voice === 'high');
    phrase.slice(1, -1).forEach(({ vibrato }) => assert.equal(vibrato, undefined, name));
  }));
  assert.ok(LAND_SONGS.filter(isPhrased).every((name) => BARS.some((bar) => scoreBar(SONGS[name], bar, RESTED_MOOD).some(({ vibrato }) => vibrato === 'closing'))));
});

test('a closing vibrato starts late, blooms and dies away; an opening one is there at once and calms down', () => {
  assert.equal(rockingAt('closing', 0.1), 0);
  assert.ok(rockingAt('closing', 0.6) > 0.95);
  assert.ok(rockingAt('closing', 1) < 1e-9);
  assert.ok(rockingAt('opening', 0.08) > 0.9);
  assert.equal(rockingAt('opening', 0.7), 0);
});

test('a group of players never rocks as one hand, and stays within what violinists do', () => {
  const hands = handsOf(5, createRng(9));
  assert.equal(new Set(hands.map(({ hertz }) => hertz)).size, 5);
  hands.forEach((hand) => {
    assert.ok(hand.hertz >= 5 && hand.hertz <= 8);
    assert.ok(Math.max(...rockingCurve(hand, 'closing', 3).map(Math.abs)) <= VIBRATO.cents[1] + VIBRATO.groupCents);
  });
});

test('the highs keep their place but never lead: each octave above a full voice is at least 6 dB quieter, and none is lost', () => {
  const octaves = [440, 880, 1760, 3520].map(airiness);
  octaves.forEach((share, index) => assert.ok(share > 0 && (index === 0 || share <= octaves[index - 1]! / 2)));
  assert.equal(airiness(VOICES.high.fullHertz / 2), 1);
});

test('arpeggios belong to the ship alone and never climb to the top: each note stays below the lowest high phrase', () => {
  everyBar((name, bar, mood) => scoreBar(SONGS[name], bar, mood).filter(({ voice }) => voice === 'arpeggio').forEach(({ pitches }) => {
    assert.ok((SHIP_SONGS as readonly SongName[]).includes(name), name);
    assert.ok(hertzOf(pitches[0]) < 440, name);
  }));
  assert.ok(BARS.every((bar) => scoreBar(SONGS['ship-hyperdrive'], bar, RESTED_MOOD).some(({ voice }) => voice === 'arpeggio')));
});
