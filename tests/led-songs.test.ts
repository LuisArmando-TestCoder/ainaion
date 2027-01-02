/** @central What O asked of the garden and the lagoon cave: one slow, continuous voice over the drone carries the melody alone, every note is in tune, and what sounds with it is in harmony. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classOf, droneOf, FOUR, hertzOf as hertz, isConsonant, LED, type Note, notesOf, RAGAS, RESTED_MOOD, rubs, scoreBar, type Singing, TICKS } from '../src/engine/music/index.ts';
import { SONG_NAMES, SONGS, type SongName } from '../src/game/songs.ts';
import { melodyAt } from '../src/app/audio/music/singing.ts';

const LED_SONGS = SONG_NAMES.filter((name) => SONGS[name].isLedByDrone);
const GROUPS = Array.from({ length: 16 }, (_, group) => group * FOUR);
const LONGEST_REST_TICKS = 0;
const singingOf = (name: SongName): Singing => SONGS[name].sings!;

interface Placed extends Note {
  readonly from: number;
}

const groupOf = (name: SongName, bar: number): readonly Placed[] =>
  Array.from({ length: FOUR }, (_, repeat) => scoreBar(SONGS[name], bar + repeat, RESTED_MOOD).map((note) => ({ ...note, from: repeat * TICKS + note.tick }))).flat();
const everyGroup = (check: (name: SongName, notes: readonly Placed[]) => void): void => LED_SONGS.forEach((name) => GROUPS.forEach((bar) => check(name, groupOf(name, bar))));
const lineIn = (notes: readonly Placed[]): Placed & Required<Pick<Note, 'sung'>> => notes.find((note): note is Placed & Required<Pick<Note, 'sung'>> => note.sung !== undefined)!;

test('the garden and the lagoon cave are led by their drone', () => {
  assert.deepEqual([...LED_SONGS].sort(), ['cave-lagoon', 'garden']);
});

test('one voice sings without a gap, and no other voice has a melody', () => {
  everyGroup((name, notes) => {
    assert.deepEqual([...new Set(notes.map(({ voice }) => voice))].sort(), ['drone', 'high', 'shadow', 'singer'], name);
    const lines = notes.filter(({ voice }) => voice === 'singer');
    assert.equal(lines.length, 1);
    assert.ok(lines[0]!.from === 0 && FOUR * TICKS - lines[0]!.ticks <= LONGEST_REST_TICKS);
  });
});

test('the melody is slow and near: few notes, each held, and no wide leap', () => {
  everyGroup((name, notes) => {
    const { swaras } = lineIn(notes).sung;
    assert.ok(swaras.length >= 2 && swaras.length <= 7, `${name}: ${swaras.length}`);
    swaras.slice(1).forEach(({ at, pitch }, index) => {
      const before = swaras[index]!;
      const moments = (at - before.at) * 32;
      assert.ok(moments > (rubs(before.pitch, singingOf(name)) ? LED.passes : LED.holds) - 1e-6, name);
      assert.ok(Math.abs(pitch - before.pitch) <= 7, `${name}: ${before.pitch} to ${pitch}`);
    });
  });
});

test('a held note is exactly in tune: no bend, no swing, no quarter tone', () => {
  everyGroup((name, notes) => {
    const { sung } = lineIn(notes);
    const seconds = 16;
    const [first] = sung.swaras;
    sung.swaras.forEach(({ at, pitch }) => {
      const apart = melodyAt(sung, seconds, 0, at * seconds + 0.05) - melodyAt(sung, seconds, 0, 0);
      assert.ok(Math.abs(apart - 1200 * Math.log2(hertz(pitch) / hertz(first!.pitch))) < 1e-6, name);
    });
    assert.ok(notes.every(({ touch }) => !touch?.leansCents));
  });
});

test('Sa is where every ratio is pure, and every note belongs to the raga', () => {
  LED_SONGS.forEach((name) => {
    const { raga, sa } = singingOf(name);
    assert.equal(sa, 'A');
    const notes = notesOf(sa, [...RAGAS[raga].up, ...RAGAS[raga].down]);
    GROUPS.forEach((bar) => groupOf(name, bar).forEach(({ voice, pitches }) => assert.ok(pitches.every((pitch) => notes.includes(classOf(pitch))), `${name}, ${voice}`)));
  });
});

test('every tone of the high voice is in pure harmony with Sa and with all that is held while it rings', () => {
  everyGroup((name, notes) => {
    const line = lineIn(notes);
    const { swaras } = line.sung;
    const high = notes.filter(({ voice }) => voice === 'high');
    assert.ok(high.length >= FOUR, name);
    high.forEach(({ from, ticks, pitches: [tone] }) => {
      assert.ok(!rubs(tone, singingOf(name)) && droneOf(singingOf(name)).includes('A'));
      swaras.filter(({ at }, index) => at * line.ticks < from + ticks && (swaras[index + 1]?.at ?? 1) * line.ticks > from).forEach(({ pitch }) => assert.ok(isConsonant(tone, pitch), `${name}: ${classOf(tone)} over ${classOf(pitch)}`));
    });
  });
});

test('a note that rubs against the drone only passes', () => {
  everyGroup((name, notes) => {
    const { swaras } = lineIn(notes).sung;
    swaras.forEach(({ at, pitch }, index) => assert.ok(!rubs(pitch, singingOf(name)) || (swaras[index + 1]?.at ?? 1) - at <= (LED.passes + 1e-6) / 32, name));
  });
});
