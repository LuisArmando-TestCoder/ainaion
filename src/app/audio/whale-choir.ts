/** @central Who sings what and when. Every whale repeats its own phrase in its own register, as humpbacks do, with long rests. A whale that swims before the sun always sings, at once and without resting, until it has passed. The choir only keeps them from starting together and from choosing notes that grate. */
import { createRng, type Rng } from '../../engine/rng/index.ts';
import { type CallKind, type SungCall, WHALE_CALLS } from './whale-calls.ts';
import { openingFor } from './whale-registers.ts';

export const WHALE_CHOIR = {
  middleMetres: 96,
  lowerThanHumpbacks: 0.75,
  pitchBySize: 0.35,
  longerThanHumpbacks: 2,
  lengthBySize: 0.2,
  leapSemitones: 6.5,
  leapBySize: 0.4,
  secondsVary: 0.1,
  secondsBetweenCalls: [2.5, 6],
  secondsBetweenPhrases: [20, 45],
  startsApartSeconds: 2.5,
  firstWithinSeconds: 9,
  rootHertz: 55,
  scale: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3],
  octaves: 5,
  wandersSemitones: 2,
  closestSemitones: 2.8,
  phrases: [
    ['descent', 'wave', 'arch'],
    ['arch', 'plateau'],
    ['valley', 'fall', 'wave'],
    ['wave', 'arch', 'fall'],
  ],
} as const;

export interface WhaleVoice {
  readonly pitch: number;
  readonly tempo: number;
  readonly leapSemitones: number;
  readonly phrase: readonly CallKind[];
}

interface Singer {
  readonly voice: WhaleVoice;
  sung: number;
  endsAt: number;
  nextAt: number;
}

export interface Choir {
  readonly step: (seconds: number, beforeSun?: readonly boolean[]) => SungCall | null;
}

const NOTES = Array.from({ length: WHALE_CHOIR.octaves }, (_, octave) => WHALE_CHOIR.scale.map((ratio) => WHALE_CHOIR.rootHertz * 2 ** octave * ratio)).flat();
const semitonesBetween = (a: number, b: number): number => Math.abs(12 * Math.log2(a / b));
const UNISON_SEMITONES = 0.01;

export function whaleVoice(lengthMetres: number, index: number): WhaleVoice {
  const size = lengthMetres / WHALE_CHOIR.middleMetres;
  return {
    pitch: WHALE_CHOIR.lowerThanHumpbacks * size ** -WHALE_CHOIR.pitchBySize,
    tempo: WHALE_CHOIR.longerThanHumpbacks * size ** WHALE_CHOIR.lengthBySize,
    leapSemitones: WHALE_CHOIR.leapSemitones * size ** WHALE_CHOIR.leapBySize,
    phrase: WHALE_CHOIR.phrases[index % WHALE_CHOIR.phrases.length]!,
  };
}

export function sitsWell(hertz: number, others: readonly number[]): boolean {
  return others.every((other) => {
    const apart = semitonesBetween(hertz, other);
    return apart < UNISON_SEMITONES || apart > WHALE_CHOIR.closestSemitones;
  });
}

export function noteNear(wanted: number, sounding: readonly number[]): number {
  const nearest = [...NOTES].sort((a, b) => semitonesBetween(a, wanted) - semitonesBetween(b, wanted));
  return nearest.find((note) => sitsWell(note, sounding)) ?? nearest[0]!;
}

export function naturalHertz(kind: CallKind): number {
  const { hertz, loudestAt } = WHALE_CALLS[kind];
  return hertz[Math.round(loudestAt * (hertz.length - 1))]!;
}

export function composeCall(whale: number, voice: WhaleVoice, kind: CallKind, sounding: readonly number[], random: Rng): SungCall {
  const shape = WHALE_CALLS[kind];
  const wanders = WHALE_CHOIR.wandersSemitones * (2 * random() - 1);
  const hertz = noteNear(naturalHertz(kind) * voice.pitch * 2 ** (wanders / 12), sounding);
  const body = shape.seconds * shape.stretch * voice.tempo * (1 + WHALE_CHOIR.secondsVary * (2 * random() - 1));
  const opening = shape.opensHigh > 0 ? openingFor(body, voice.leapSemitones, shape.opensHigh, random) : null;
  return { whale, kind, hertz, seconds: body + (opening?.seconds ?? 0), seed: Math.floor(random() * 2 ** 32), opening };
}

export function createChoir(lengths: readonly number[], seed: number): Choir {
  const random = createRng(seed);
  const between = ([least, most]: readonly [number, number]): number => least + (most - least) * random();
  const singers: readonly Singer[] = lengths.map((metres, index) => ({ voice: whaleVoice(metres, index), sung: 0, endsAt: 0, nextAt: random() * WHALE_CHOIR.firstWithinSeconds }));
  let now = 0;
  let lastStart = -Infinity;
  let sounding: { readonly hertz: number; readonly endsAt: number }[] = [];

  return {
    step: (seconds, beforeSun = []) => {
      now += seconds;
      const isBeforeSun = (singer: Singer): boolean => beforeSun[singers.indexOf(singer)] === true;
      singers.filter(isBeforeSun).forEach((singer) => (singer.nextAt = Math.min(singer.nextAt, singer.endsAt + WHALE_CHOIR.secondsBetweenCalls[1])));
      if (now - lastStart < WHALE_CHOIR.startsApartSeconds) return null;
      const due = singers.filter((singer) => singer.nextAt <= now).sort((a, b) => Number(isBeforeSun(b)) - Number(isBeforeSun(a)) || a.nextAt - b.nextAt)[0];
      if (!due) return null;
      const { voice } = due;
      sounding = sounding.filter((call) => call.endsAt > now);
      const call = composeCall(singers.indexOf(due), voice, voice.phrase[due.sung % voice.phrase.length]!, sounding.map(({ hertz }) => hertz), random);
      due.sung += 1;
      const phraseEnds = due.sung % voice.phrase.length === 0;
      due.endsAt = now + call.seconds;
      due.nextAt = due.endsAt + between(phraseEnds ? WHALE_CHOIR.secondsBetweenPhrases : WHALE_CHOIR.secondsBetweenCalls);
      lastStart = now;
      sounding.push({ hertz: call.hertz, endsAt: due.endsAt });
      return call;
    },
  };
}
