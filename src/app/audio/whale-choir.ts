/** @central Who sings what and when. Every whale repeats its own phrase in its own register, as humpbacks do, and the choir only keeps them from starting together and from choosing notes that grate. */
import { createRng } from '../../engine/rng/index.ts';
import { type CallKind, type SungCall, WHALE_CALLS } from './whale-calls.ts';

export const WHALE_CHOIR = {
  middleMetres: 96,
  lowerThanHumpbacks: 0.75,
  pitchBySize: 0.35,
  longerThanHumpbacks: 2,
  lengthBySize: 0.2,
  secondsBetweenCalls: [2.5, 6],
  secondsBetweenPhrases: [9, 20],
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
  readonly phrase: readonly CallKind[];
}

export interface Choir {
  readonly step: (seconds: number) => SungCall | null;
}

const NOTES = Array.from({ length: WHALE_CHOIR.octaves }, (_, octave) => WHALE_CHOIR.scale.map((ratio) => WHALE_CHOIR.rootHertz * 2 ** octave * ratio)).flat();
const semitonesBetween = (a: number, b: number): number => Math.abs(12 * Math.log2(a / b));
const UNISON_SEMITONES = 0.01;

export function whaleVoice(lengthMetres: number, index: number): WhaleVoice {
  const size = lengthMetres / WHALE_CHOIR.middleMetres;
  return {
    pitch: WHALE_CHOIR.lowerThanHumpbacks * size ** -WHALE_CHOIR.pitchBySize,
    tempo: WHALE_CHOIR.longerThanHumpbacks * size ** WHALE_CHOIR.lengthBySize,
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

export function createChoir(lengths: readonly number[], seed: number): Choir {
  const random = createRng(seed);
  const between = ([least, most]: readonly [number, number]): number => least + (most - least) * random();
  const singers = lengths.map((metres, index) => ({ voice: whaleVoice(metres, index), sung: 0, nextAt: random() * WHALE_CHOIR.firstWithinSeconds }));
  let now = 0;
  let lastStart = -Infinity;
  let sounding: { readonly hertz: number; readonly endsAt: number }[] = [];

  return {
    step: (seconds) => {
      now += seconds;
      if (now - lastStart < WHALE_CHOIR.startsApartSeconds) return null;
      const due = singers.filter((singer) => singer.nextAt <= now).sort((a, b) => a.nextAt - b.nextAt)[0];
      if (!due) return null;
      const { voice } = due;
      const kind = voice.phrase[due.sung % voice.phrase.length]!;
      const shape = WHALE_CALLS[kind];
      const wanders = WHALE_CHOIR.wandersSemitones * (2 * random() - 1);
      sounding = sounding.filter((call) => call.endsAt > now);
      const hertz = noteNear(naturalHertz(kind) * voice.pitch * 2 ** (wanders / 12), sounding.map((call) => call.hertz));
      const lasts = shape.seconds * shape.stretch * voice.tempo * (0.9 + 0.2 * random());
      due.sung += 1;
      const phraseEnds = due.sung % voice.phrase.length === 0;
      due.nextAt = now + lasts + between(phraseEnds ? WHALE_CHOIR.secondsBetweenPhrases : WHALE_CHOIR.secondsBetweenCalls);
      lastStart = now;
      sounding.push({ hertz, endsAt: now + lasts });
      return { whale: singers.indexOf(due), kind, hertz, seconds: lasts, seed: Math.floor(random() * 2 ** 32) };
    },
  };
}
