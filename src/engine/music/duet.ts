/** @central The song of the two white giants when they meet. Four rounds in four, between two moments of nothing but air. The great one calls in the middle of the scale, with brass, a choir and a whistle above its whale voice; the little one answers two octaves higher, with short cries, a small whale voice and a small choir, and neither brass nor middles. The first three rounds ask, the last one comes home. `secondsIn` counts from the moment they meet, and `DUET.seconds` is how long the great one stands still for it. */
import type { Vec3 } from '../math/index.ts';
import { FOUR } from './meter.ts';
import { type PitchClass, type Pitches, sounding, TUNING, voicing } from './tuning.ts';

export const DUET = {
  seconds: 60,
  airFirst: 2,
  roundSeconds: 14,
  great: { brassFrom: 12, brassApart: 4, choirFrom: 24, choirApart: 3, whistlesOctaves: 1 },
  little: { octaves: 2, choirFrom: 48, choirApart: 3 },
  rounds: [
    { harmony: ['D', 'F#', 'A'], melody: [24, 33, 29], strength: 0.75 },
    { harmony: ['F#', 'A', 'C#'], melody: [24, 33, 28], strength: 0.88 },
    { harmony: ['D', 'F#', 'A'], melody: [29, 36, 33], strength: 1 },
    { harmony: ['A', 'C#', 'E'], melody: [33, 31, 28, 24], strength: 0.85 },
  ],
} as const satisfies { readonly rounds: readonly { readonly harmony: readonly PitchClass[]; readonly melody: readonly number[]; readonly strength: number }[]; readonly [setting: string]: unknown };

export interface Duet {
  readonly big: Vec3;
  readonly little: Vec3;
  readonly secondsIn: number;
}

export type Singer = 'big' | 'little';
export type DuetVoice = 'brass' | 'choir' | 'whale' | 'whistle' | 'cry';

export interface DuetNote {
  readonly singer: Singer;
  readonly voice: DuetVoice;
  readonly at: number;
  readonly seconds: number;
  readonly pitches: Pitches;
  readonly strength: number;
}

type Line = readonly [singer: Singer, voice: DuetVoice, beat: number, beats: number, pitches: readonly number[]];

const BEAT_SECONDS = DUET.roundSeconds / FOUR ** 2;
const raised = (pitches: readonly number[], octaves: number): readonly number[] => pitches.map((pitch) => pitch + octaves * TUNING.stepsPerOctave);

function linesOf({ harmony, melody }: (typeof DUET.rounds)[number]): readonly Line[] {
  const { great, little } = DUET;
  const answer = raised(melody, little.octaves);
  const cry = answer.slice(1, 3);
  return [
    ['big', 'brass', 0, 9, voicing(harmony, great.brassFrom, great.brassApart)],
    ['big', 'choir', 0, 12, voicing(harmony, great.choirFrom, great.choirApart)],
    ['big', 'whale', 1, 7, melody.slice(-1)],
    ['big', 'whistle', 4, 5, raised(melody, great.whistlesOctaves)],
    ['little', 'cry', 8, 0.5, cry],
    ['little', 'cry', 8.5, 0.5, cry],
    ['little', 'whale', 9, 5, answer.slice(-1)],
    ['little', 'choir', 9, 7, voicing(harmony, little.choirFrom, little.choirApart)],
  ];
}

export const DUET_NOTES: readonly DuetNote[] = DUET.rounds.flatMap((round, index) =>
  linesOf(round).flatMap(([singer, voice, beat, beats, notes]) => {
    const pitches = sounding(notes);
    return pitches ? [{ singer, voice, pitches, at: DUET.airFirst + index * DUET.roundSeconds + beat * BEAT_SECONDS, seconds: beats * BEAT_SECONDS, strength: round.strength }] : [];
  }),
);

export const duetNotesBetween = (from: number, to: number): readonly DuetNote[] => DUET_NOTES.filter(({ at }) => at >= from && at < to);
