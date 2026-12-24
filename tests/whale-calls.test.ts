import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bendAt, CALL_KINDS, CALL_LIFE, callCurves, type CallKind, type SungCall, WHALE_CALLS } from '../src/app/audio/whale-calls.ts';
import { composeCall, createChoir, naturalHertz, sitsWell, WHALE_CHOIR, whaleVoice } from '../src/app/audio/whale-choir.ts';
import { echoTail, WHALE_ECHO } from '../src/app/audio/whale-echo.ts';
import { ceilingCurve, hearWhales, metresFromBody, underCeiling, WHALE_LOUDNESS, whaleLoudness } from '../src/app/audio/whale-loudness.ts';
import { registerAt } from '../src/app/audio/whale-registers.ts';
import { type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { WHALES } from '../src/engine/world/space-whale.ts';

const STEP = 1 / 60;
const LISTENED_SECONDS = 1800;
const SEEDS = [1, 7, 52];
const LENGTHS = WHALES.map((whale) => whale.lengthMetres);
const EARS: Vec3 = [0, 0, 0];

interface Heard extends SungCall {
  readonly at: number;
}

function listen(seed: number): readonly Heard[] {
  const choir = createChoir(LENGTHS, seed);
  const heard: Heard[] = [];
  for (let tick = 0; tick * STEP < LISTENED_SECONDS; tick++) {
    const call = choir.step(STEP);
    if (call) heard.push({ ...call, at: tick * STEP });
  }
  return heard;
}

function likeness(a: readonly number[], b: readonly number[]): number {
  const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
  const [middleA, middleB] = [mean(a), mean(b)];
  const together = a.reduce((sum, value, index) => sum + (value - middleA) * (b[index]! - middleB), 0);
  const spread = (values: readonly number[], middle: number): number => Math.sqrt(values.reduce((sum, value) => sum + (value - middle) ** 2, 0));
  return together / (spread(a, middleA) * spread(b, middleB));
}

test('every call keeps the pitch shape of the real humpback call it was read from', () => {
  for (const kind of CALL_KINDS) {
    const real = WHALE_CALLS[kind].hertz.map((hertz) => Math.log2(hertz));
    const sung = real.map((_, index) => bendAt(kind, index / (real.length - 1)));
    assert.ok(likeness(real, sung) > 0.9, `${kind} is ${likeness(real, sung).toFixed(2)} alike`);
  }
});

test('a space whale sings a little lower and longer than a humpback, never several times so', () => {
  LENGTHS.forEach((metres, index) => {
    const voice = whaleVoice(metres, index);
    assert.ok(voice.pitch > 0.5 && voice.pitch < 1, `pitch ${voice.pitch}`);
    assert.ok(voice.tempo > 1.5 && voice.tempo < 2.5, `tempo ${voice.tempo}`);
  });
  const bySize = [...LENGTHS].sort((a, b) => a - b).map((metres) => whaleVoice(metres, 0).pitch);
  bySize.slice(1).forEach((pitch, index) => assert.ok(pitch < bySize[index]!));
});

test('no two whales sing the same phrase in the same register', () => {
  const voices = LENGTHS.map((metres, index) => whaleVoice(metres, index));
  assert.equal(new Set(voices.map((voice) => voice.phrase.join())).size, LENGTHS.length);
  assert.equal(new Set(voices.map((voice) => voice.pitch)).size, LENGTHS.length);
});

test('whales never start together, never talk over themselves, and every one of them sings', () => {
  for (const seed of SEEDS) {
    const heard = listen(seed);
    heard.slice(1).forEach((call, index) => assert.ok(call.at - heard[index]!.at > 2.4));
    LENGTHS.forEach((_, whale) => {
      const own = heard.filter((call) => call.whale === whale);
      assert.ok(own.length > 40, `whale ${whale} sang ${own.length} calls`);
      own.slice(1).forEach((call, index) => assert.ok(call.at >= own[index]!.at + own[index]!.seconds));
    });
  }
});

test('notes heard together never sit close enough to grate, and stay near the pitch the whale wanted', () => {
  for (const seed of SEEDS) {
    const heard = listen(seed);
    let together = 0;
    for (const call of heard) {
      const others = heard.filter((other) => other !== call && other.at < call.at && other.at + other.seconds > call.at);
      together += Number(others.length > 0);
      assert.ok(sitsWell(call.hertz, others.map((other) => other.hertz)));
      const wanted = naturalHertz(call.kind) * whaleVoice(LENGTHS[call.whale]!, call.whale).pitch;
      assert.ok(Math.abs(12 * Math.log2(call.hertz / wanted)) < 7, `${call.kind} is ${(12 * Math.log2(call.hertz / wanted)).toFixed(1)} semitones away`);
    }
    assert.ok(together > 20, 'whales should overlap sometimes');
  }
});

test('the same seed sings the same song', () => {
  assert.deepEqual(listen(7), listen(7));
});

const semitones = (from: number, to: number): number => 12 * Math.log2(to / from);
const MOANS = CALL_KINDS.filter((kind) => WHALE_CALLS[kind].opensHigh > 0);
const takesOf = (kind: CallKind): readonly SungCall[] => LENGTHS.flatMap((metres, whale) => Array.from({ length: 40 }, (_, take) => composeCall(whale, whaleVoice(metres, whale), kind, [], createRng(take + 1))));

test('a call swells from silence to silence without a step, and never passes full loudness by much', () => {
  for (const kind of CALL_KINDS) {
    for (const call of takesOf(kind)) {
      const { level } = callCurves(call);
      assert.ok(level[0]! < 1e-6 && level.at(-1)! < 1e-6);
      assert.ok(Math.max(...level) > 0.95 && Math.max(...level) < 1.1, `${kind} peaks at ${Math.max(...level)}`);
      level.slice(1).forEach((value, point) => assert.ok(Math.abs(value - level[point]!) * CALL_LIFE.curvePointsPerSecond < 5, `${kind} swells too fast`));
    }
  }
});

test('calls without an opening never jump in pitch', () => {
  for (const kind of CALL_KINDS.filter((each) => !MOANS.includes(each))) {
    for (const call of takesOf(kind)) {
      assert.equal(call.opening, null);
      const { hertz } = callCurves(call);
      hertz.slice(1).forEach((value, point) => assert.ok(Math.abs(semitones(hertz[point]!, value)) < 0.2));
    }
  }
});

test('a moan sinks from a whispered whistle through head voice, and breaks once into the full voice', () => {
  for (const kind of MOANS) {
    for (const call of takesOf(kind)) {
      const { whistleSeconds, seconds, leapSeconds } = call.opening!;
      const [whistle, head, full] = [whistleSeconds * 0.5, seconds - leapSeconds / 2, seconds + 1.5].map((at) => registerAt(call.opening!, at)) as [ReturnType<typeof registerAt>, ReturnType<typeof registerAt>, ReturnType<typeof registerAt>];
      assert.ok(whistle.semitonesAbove > head.semitonesAbove && head.semitonesAbove > full.semitonesAbove);
      assert.ok(whistle.whisper > head.whisper && head.whisper > full.whisper);
      assert.ok(whistle.fullness < head.fullness && head.fullness < full.fullness);
      const { hertz } = callCurves(call);
      const fast = Array.from(hertz.slice(1), (value, point) => (semitones(hertz[point]!, value) * CALL_LIFE.curvePointsPerSecond < -25 ? point / CALL_LIFE.curvePointsPerSecond : -1)).filter((at) => at >= 0);
      assert.ok(fast.every((at) => Math.abs(at - seconds) < 0.2), `${kind} breaks more than once`);
    }
  }
});

test('breaks vary in place and size, stay within the leaps measured in people, and grow with the whale', () => {
  const openings = MOANS.flatMap((kind) => takesOf(kind));
  const places = openings.map((call) => call.opening!.seconds / call.seconds);
  const leaps = openings.map((call) => call.opening!.leapSemitones);
  assert.ok(Math.min(...places) > 0.24 && Math.max(...places) < 0.5 && Math.max(...places) - Math.min(...places) > 0.05);
  assert.ok(Math.min(...leaps) > 2 && Math.max(...leaps) < 17 && Math.max(...leaps) - Math.min(...leaps) > 3);
  const smooth = openings.filter((call) => call.opening!.leapSeconds > 0.5).length / openings.length;
  assert.ok(smooth > 0.1 && smooth < 0.4, `${smooth} of the breaks are smoothed over`);
  const bySize = LENGTHS.map((metres, index) => ({ metres, leap: whaleVoice(metres, index).leapSemitones })).sort((a, b) => a.metres - b.metres);
  bySize.slice(1).forEach(({ leap }, index) => assert.ok(leap > bySize[index]!.leap));
});

test('a whale grows louder as it nears, along a smooth step that stops at a limit', () => {
  assert.equal(whaleLoudness(0), 1);
  assert.equal(whaleLoudness(WHALE_LOUDNESS.fullMetres), 1);
  assert.equal(whaleLoudness(WHALE_LOUDNESS.silentMetres), 0);
  assert.ok(Math.abs(whaleLoudness((WHALE_LOUDNESS.fullMetres + WHALE_LOUDNESS.silentMetres) / 2) - 0.5) < 1e-9);
  for (let metres = 1; metres < 700; metres++) {
    const change = whaleLoudness(metres - 1) - whaleLoudness(metres);
    assert.ok(change >= 0 && change < 0.004);
  }
  assert.equal(metresFromBody({ at: [100, 0, 0], lengthMetres: 150 }, EARS), 25);
});

test('all the whales at once are no louder than one of them', () => {
  const crowd = Array.from({ length: 12 }, () => ({ at: EARS, lengthMetres: 100 }));
  const energy = hearWhales(crowd, EARS).reduce((sum, heard) => sum + heard.loudness ** 2, 0);
  assert.ok(energy <= 1 + 1e-9);
  assert.equal(hearWhales(crowd.slice(0, 1), EARS)[0]!.loudness, 1);
});

test('no sample can pass the ceiling, and quiet samples are left untouched', () => {
  for (let sample = -4; sample <= 4; sample += 0.01) assert.ok(Math.abs(underCeiling(sample)) <= WHALE_LOUDNESS.ceiling);
  assert.equal(underCeiling(0.1), 0.1);
  const curve = ceilingCurve(1025);
  curve.slice(1).forEach((value, index) => assert.ok(value >= curve[index]!));
  assert.ok(Math.max(...curve) <= WHALE_LOUDNESS.ceiling);
});

test('a far whale is duller and more echo than a near one', () => {
  const [near, far] = hearWhales([{ at: [50, 0, 0], lengthMetres: 60 }, { at: [400, 0, 0], lengthMetres: 60 }], EARS);
  assert.ok(near!.toneHertz > far!.toneHertz * 2);
  assert.ok(far!.wet / far!.dry > near!.wet / near!.dry);
});

test('the echo blooms softly, then dies away to nothing', () => {
  const rate = 8000;
  const tail = echoTail(rate, createRng(1));
  const loudness = (from: number, to: number): number => Math.sqrt(tail.slice(from * rate, to * rate).reduce((sum, value) => sum + value * value, 0) / ((to - from) * rate));
  assert.equal(tail.length, WHALE_ECHO.seconds * rate);
  assert.ok(loudness(0, 0.01) < loudness(0.2, 0.4) / 3);
  assert.ok(loudness(3, 3.5) > loudness(0.2, 0.7) / 100);
  assert.ok(loudness(6.5, 7) < loudness(0.2, 0.7) / 500);
});

test('a whale before the sun starts to sing at once and does not rest until it has passed', () => {
  const longestSilence = WHALE_CHOIR.secondsBetweenCalls[1] + 2 * WHALE_CHOIR.startsApartSeconds;
  for (const seed of SEEDS) {
    for (const whale of LENGTHS.keys()) {
      for (const from of [0, 31, 77, 140]) {
        const choir = createChoir(LENGTHS, seed);
        let sungUntil = 0;
        for (let now = 0; now < from + 60; now += STEP) {
          const isPassing = now >= from;
          const call = choir.step(STEP, LENGTHS.map((_, index) => isPassing && index === whale));
          if (call?.whale === whale) sungUntil = now + call.seconds;
          if (isPassing) assert.ok(now - Math.max(sungUntil, from) < longestSilence, `whale ${whale} is silent ${now - from} s into its crossing`);
        }
      }
    }
  }
});

test('a whale before the sun is heard however far away it swims', () => {
  const [heard] = hearWhales([{ at: [900, 0, 0], lengthMetres: 60, beforeSun: 1 }], EARS);
  assert.equal(heard!.loudness, WHALE_LOUDNESS.leastBeforeSun);
});
