/** @central The singer: a fluid that obeys Navier-Stokes gives the rise and fall, a raga gives the notes, and a simulated mouth gives the voice. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classOf, createFlow, dronePlucks, type Emotion, EMOTIONS, entrancesOf, FLOW, FOUR, hertzOf, linesOf, notesOf, rehearse, phraseFor, placeOfBar, type Raga, RAGAS, RESTED_MOOD, scoreBar, singsIn, type Song, type Sung, type Water, wayOf, comesHome, noteOf } from '../src/engine/music/index.ts';
import { SONG_NAMES, SONGS, type SongName } from '../src/game/songs.ts';
import { shareIn } from '../src/app/audio/music/music.ts';
import { breathAt, meendSeconds, melodyAt, mouthAt, SINGING, VOWELS } from '../src/app/audio/music/singing.ts';

const BARS = Array.from({ length: 64 }, (_, bar) => bar);
const WATERS: readonly Water[] = Object.values(EMOTIONS).map(({ water }) => water);
const STILL_WATERS = WATERS.map((water) => ({ ...water, stirred: 0 }));
const sungIn = (name: SongName): readonly { readonly bar: number; readonly sung: Sung }[] => SONGS[name].isLedByDrone ? BARS.flatMap((bar) => scoreBar(SONGS[name], bar, RESTED_MOOD).flatMap(({ sung }) => (sung ? [{ bar, sung }] : []))) : BARS.flatMap((bar) => entrancesOf(SONGS[name], bar, phraseFor(SONGS[name], bar, RESTED_MOOD).length > 0 ? phraseFor(SONGS[name], bar, RESTED_MOOD) : [{ tick: 48, pitch: 43 }]).map(({ sung }) => ({ bar, sung })));
const everySinger = (check: (song: Song, name: SongName, bar: number, sung: Sung) => void): void => SONG_NAMES.forEach((name) => sungIn(name).forEach(({ bar, sung }) => check(SONGS[name], name, bar, sung)));

test('the fluid never piles up, and without stirring its viscosity only ever calms it', () => {
  STILL_WATERS.forEach((water) => {
    const flow = createFlow(7, water);
    let before = flow.energy();
    assert.ok(Math.abs(Math.sqrt(before) - water.speed) < 1e-3);
    for (let step = 0; step < FLOW.phrases * FLOW.stepsPerPhrase; step++) {
      flow.step();
      assert.ok(flow.leaks() < 1e-3, `leaks ${flow.leaks()}`);
      assert.ok(flow.energy() <= before * 1.01 && Number.isFinite(flow.energy()));
      before = flow.energy();
    }
  });
});

test('thicker water calms sooner', () => {
  const left = (viscosity: number): number => {
    const flow = createFlow(3, { eddies: 4, speed: 0.5, viscosity, stirred: 0 });
    for (let step = 0; step < FLOW.stepsPerPhrase; step++) flow.step();
    return flow.energy();
  };
  assert.ok(left(0.004) < left(0.0005));
});

test('a line is the smooth height of one drifting singer, the same every time, and two singers in one water differ', () => {
  WATERS.forEach((water) => {
    const [one, other] = linesOf(11, water, 0) as [ReturnType<typeof linesOf>[number], ReturnType<typeof linesOf>[number]];
    assert.equal(one.heights.length, FLOW.stepsPerPhrase + 1);
    one.heights.slice(1).forEach((height, index) => assert.ok(Math.abs(height - one.heights[index]!) < 0.15));
    assert.notDeepEqual(one.heights, other.heights);
  });
  const [before] = linesOf(11, WATERS[0]!, 1);
  Array.from({ length: FLOW.remembers + 2 }, (_, seed) => linesOf(100 + seed, WATERS[0]!, 0));
  assert.deepEqual(linesOf(11, WATERS[0]!, 1)[0], before);
});

test('each raga holds Sa, at least five notes, and its strong notes both ways', () => {
  Object.values(RAGAS).forEach(({ up, down, strong }: Raga) => {
    [up, down].forEach((way) => assert.ok(way.includes('S') && way.length >= 5 && strong.every((swara) => way.includes(swara))));
    assert.ok([...up, ...down].some((swara) => swara === 'm' || swara === 'M' || swara === 'P'));
  });
});

test('the raga of a song fits its chords: at most one of its notes is new to the song, and Sa is not', () => {
  SONG_NAMES.forEach((name) => {
    const { sings, scale } = SONGS[name];
    if (!sings) return;
    const { up, down }: Raga = RAGAS[sings.raga];
    const strangers = [...new Set(notesOf(sings.sa, [...up, ...down]))].filter((note) => !(scale as readonly string[]).includes(note));
    assert.ok((scale as readonly string[]).includes(sings.sa) && strangers.length <= 1, `${name}: ${strangers.join(' ')}`);
  });
});

test('a rising voice takes only rising notes of the raga, a falling one only falling notes', () => {
  everySinger(({ sings }, name, _, { swaras }) => {
    const { up, down }: Raga = RAGAS[sings!.raga];
    swaras.slice(1).forEach(({ pitch }, index) => {
      const before = swaras[index]!.pitch;
      assert.notEqual(pitch, before);
      assert.ok(notesOf(sings!.sa, pitch > before ? up : down).includes(classOf(pitch)), `${name}: ${classOf(before)} to ${classOf(pitch)}`);
    });
  });
});

test('a phrase rests long on a strong note of the raga, and on Sa when it comes home', () => {
  everySinger((song, name, bar, { swaras }) => {
    const { raga, sa } = song.sings!;
    const { at, pitch } = swaras.at(-1)!;
    const homes = comesHome(song, bar) ? [sa] : RAGAS[raga].strong.filter((swara) => swara !== 'S').map((swara) => noteOf(sa, swara));
    assert.ok(homes.includes(classOf(pitch)), name);
    assert.ok(at <= 0.75, name);
  });
});

test('the voice stays where people sing, between 95 and 880 Hz', () => {
  everySinger((_, name, __, { swaras }) => swaras.forEach(({ pitch }) => assert.ok(hertzOf(pitch) > 95 && hertzOf(pitch) < 880, `${name}: ${hertzOf(pitch)}`)));
});

test('the singer comes in differently each time, and a phrase that is sung four times is the same four times', () => {
  (Object.keys(EMOTIONS) as Emotion[]).forEach((emotion) => assert.ok(new Set(EMOTIONS[emotion].enters).size >= 2, emotion));
  const ways = new Set(SONG_NAMES.flatMap((name) => BARS.filter((bar) => singsIn(SONGS[name], bar)).map((bar) => wayOf(SONGS[name], bar))));
  assert.deepEqual([...ways].sort(), ['after', 'alone', 'canon', 'emerging', 'over']);
  SONG_NAMES.forEach((name) => BARS.filter((bar) => bar % FOUR === 0 && singsIn(SONGS[name], bar) && wayOf(SONGS[name], bar) !== 'over').forEach((bar) => {
    const first = (at: number): Sung | undefined => scoreBar(SONGS[name], at, RESTED_MOOD).find(({ voice }) => voice === 'singer')?.sung;
    [1, 2, 3].forEach((repeat) => assert.deepEqual(first(bar + repeat), first(bar), name));
  }));
});

test('the singer takes the place of the middle voice, rests while songs cross, and never sings in the gallery', () => {
  SONG_NAMES.forEach((name) => BARS.forEach((bar) => {
    const voices = (bridge?: Song['scale']): readonly string[] => scoreBar(SONGS[name], bar, RESTED_MOOD, undefined, bridge).map(({ voice }) => voice);
    assert.ok(!(voices().includes('singer') && voices().includes('middle')), name);
    assert.ok(!voices(SONGS[name].scale).some((voice) => voice === 'singer' || voice === 'drone'), name);
  }));
  assert.equal(SONGS['white-room'].sings, null);
});

test('the drone holds Sa and one companion of the raga, above the deep bass, and stays out of the machines', () => {
  SONG_NAMES.forEach((name) => {
    const { sings, machine } = SONGS[name];
    const drone = BARS.flatMap((bar) => scoreBar(SONGS[name], bar, RESTED_MOOD).filter(({ voice }) => voice === 'drone'));
    if (!sings || machine) return assert.equal(drone.length, 0, name);
    assert.ok(drone.length > 0 && drone.every(({ pitches }) => hertzOf(pitches[0]) > 80), name);
    assert.equal(new Set(drone.map(({ pitches }) => classOf(pitches[0]))).size, 2, name);
    assert.ok(dronePlucks(sings).filter(({ pitch }) => classOf(pitch) === sings.sa).length === 3, name);
  });
});

test('the voice never steps: between two moments it slides', () => {
  [2, 4, 16].forEach((seconds) => [0, 1].forEach((energy) => everySinger((_, name, bar, sung) => {
    if (placeOfBar(bar).repeat !== 0) return;
    const points = Math.ceil(seconds * SINGING.pointsPerSecond);
    const cents = Array.from({ length: points }, (__, index) => melodyAt(sung, seconds, energy, (index * seconds) / (points - 1)));
    const shortest = Math.min(...sung.swaras.slice(1).map(({ at }, index) => (at - sung.swaras[index]!.at) * seconds));
    const steepest = Math.max(...cents.slice(1).map((value, index) => Math.abs(value - cents[index]!)));
    assert.ok(cents.every(Number.isFinite));
    if (shortest > 0.3) assert.ok(steepest < 130, `${name}: ${steepest} cents in one moment`);
  })));
});

test('ornaments last as long as Indian singers make them', () => {
  assert.ok(SINGING.kan.seconds <= 0.35);
  assert.ok(SINGING.andolan.heldAtLeast >= 1 && SINGING.gamak.heldAtLeast >= 0.7);
  assert.ok(meendSeconds(1) >= SINGING.meend.least && meendSeconds(20) === SINGING.meend.most);
});

test('the push of the water moves the mouth from o through a to e, and a breath begins and ends in silence', () => {
  assert.deepEqual(mouthAt(0), VOWELS.a);
  assert.ok(mouthAt(-1)[1]![0] < VOWELS.a[1][0] && mouthAt(1)[1]![0] > VOWELS.a[1][0]);
  everySinger((_, name, __, sung) => assert.ok(breathAt(sung, 0) < 1e-9 && breathAt(sung, 1) < 1e-9 && breathAt(sung, 0.5) > 0.3, name));
});

test('a line drawn by hand keeps its own breath and pitch, and the voice adds nothing', () => {
  const [breaths, bends] = [[0, 1, 0.8, 0.4, 0], [0, 200, -300, 50, 0]];
  const drawn: Sung = { swaras: [{ at: 0, pitch: 24, touches: null, sways: false }], bends, breaths, mouths: [0, 0], isDrawn: true };
  breaths.forEach((breath, index) => assert.equal(breathAt(drawn, index / 4), breath));
  bends.forEach((bend, index) => assert.ok(Math.abs(melodyAt(drawn, 8, 0, index * 2) - melodyAt(drawn, 8, 0, 0) - bend) < 1e-6));
});

test('near the Wendigo the singer and his drone are the quietest of all songs', () => {
  (['singer', 'drone'] as const).forEach((voice) => {
    const loudness = (name: SongName): number => shareIn(SONGS[name].levels, voice);
    SONG_NAMES.filter((name) => SONGS[name].sings).forEach((name) => assert.ok(loudness('wendigo') <= loudness(name) || SONGS[name].machine, name));
  });
});

test('a rehearsed line is the same as one worked out at once, and each piece of the rehearsal is small', () => {
  const [water] = WATERS;
  let pieces = 1;
  while (rehearse(901, water!) === 'rehearsing') pieces += 1;
  assert.equal(pieces, (FLOW.phrases * FLOW.stepsPerPhrase) / FLOW.stepsAtOnce + 1);
  const rehearsed = linesOf(901, water!, 1);
  Array.from({ length: FLOW.remembers }, (_, seed) => linesOf(2000 + seed, water!, 0));
  rehearse(901, water!);
  assert.deepEqual(linesOf(901, water!, 1), rehearsed);
});

test('a rehearsal that is cut short finishes the same line, and can begin again once it is forgotten', () => {
  const [water] = WATERS;
  rehearse(902, water!);
  const cutShort = linesOf(902, water!, 0);
  Array.from({ length: FLOW.remembers }, (_, seed) => linesOf(3000 + seed, water!, 0));
  while (rehearse(902, water!) === 'rehearsing');
  assert.deepEqual(linesOf(902, water!, 0), cutShort);
});
