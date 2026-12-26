/** @central Old music of the world, written out to be judged by ear. `endaro` is the opening of Tyagaraja's Endaro Mahanubhavulu, raga Sri, as it is taught. `chant` is a chant on the six syllables of the great mantra in the two-toned voice of the monks, with long horns and bowls; `steppe` is a long song over a horse-head fiddle, answered by throat singing; `flute` is a slow breath of a cedar flute. The tunes of the last three were made for this world in the manner of the old ones and quote nobody. A line of swaras is one round of eight beats: each word is one beat, `-` joins what shares it, `;` holds. */
import { playBlend } from '../src/app/audio/music/blend.ts';
import { playDrone, playSinger } from '../src/app/audio/music/singing.ts';
import { INSTRUMENTS, type Instrument } from '../src/app/audio/music/timbres.ts';
import { handsOf } from '../src/app/audio/music/vibrato.ts';
import { playBrass, playPad } from '../src/app/audio/music/voices.ts';
import { hertzOf, RESTED_MOOD, type Sung } from '../src/engine/music/index.ts';
import { type Lift, playHum, playThroats } from './overtone-voice.ts';
import { type Cue, perform, type Stage } from './stage.ts';

type Swept = readonly (readonly [beats: number, pitch: number | null])[];
type Tune = readonly (readonly [seconds: number, pitch: number, pulses?: number])[];
type Scene = readonly [seconds: number, seed: number, cuesOn: (stage: Stage) => readonly Cue[]];
type Recorded = ReturnType<typeof perform>;

const SA = 24;
const [LOW_A, LOW_E, HIGH_A] = [12, 19, 36];
const PULSE_HERTZ = 5.6;
const BENDS_PER_SECOND = 45;

const SWARA: Readonly<Record<string, number>> = { S: 0, s: 0, R: 2, r: 2, G: 3, g: 3, M: 5, m: 5, P: 7, p: 7, N: 10, n: 10 };

export function sweptOf(line: string, sa = SA): Swept {
  return line.split(' ').flatMap((beat) => {
    const parts = beat.split('-');
    return parts.flatMap((part) => {
      const notes = [...part.matchAll(/([SRGMPNsrgmpn;])(_?)/g)];
      const weights = notes.map(([, letter]) => (parts.length === 1 && notes.length === 3 && letter === letter!.toUpperCase() ? 2 : 1));
      const total = weights.reduce((sum, weight) => sum + weight, 0) * parts.length;
      return notes.map(([, letter, low], index) => [weights[index]! / total, letter === ';' ? null : sa + SWARA[letter!]! - (low ? 12 : 0)] as const);
    });
  });
}

const ENDARO = [
  '; S-R Rgr-S ; ;-sn_ sn_-P_ P_-sn_ S-;',
  'n_Sn_ S-R Rgr-S n_s-Rgr S-sn_ rs-n_p_ P_-sn_ S-;',
  'n_Sn_ S-R pm-R Rgr-S ;-sn_ rs-n_p_ P_-sn_ sgrs',
  'n_Sn_ S-R pm-np mr-Rgr S-n_s Rgr-sn_P_ P_-sn_ sgrs',
  'n_Sn_ S-S R-mr rm-P ;-M pm-R R-G grrs',
] as const;

const sungOf = (notes: readonly (readonly [seconds: number, pitch: number])[], touches: number | null, bends: readonly number[], opens: number): Sung => {
  const seconds = notes.reduce((sum, [held]) => sum + held, 0);
  const swaras = notes.map(([, pitch], index) => ({ at: notes.slice(0, index).reduce((sum, [held]) => sum + held, 0) / seconds, pitch, touches: touches === null ? null : pitch + touches, sways: false }));
  return { swaras, bends, mouths: Array.from({ length: 24 }, (_, index) => opens * Math.sin(index * 0.9)), breaths: [0.85, 1, 0.95, 1, 0.9] };
};

export function joined(swept: Swept): readonly (readonly [beats: number, pitch: number])[] {
  return swept.reduce<readonly (readonly [number, number])[]>((notes, [beats, pitch]) => {
    const last = notes.at(-1);
    if (last && (pitch === null || pitch === last[1])) return [...notes.slice(0, -1), [last[0] + beats, last[1]]];
    return pitch === null ? notes : [...notes, [beats, pitch]];
  }, []);
}

const silenceBefore = (swept: Swept): number => swept.slice(0, swept.findIndex(([, pitch]) => pitch !== null)).reduce((sum, [beats]) => sum + beats, 0);
const cue = (at: number, play: () => void): Cue => ({ at, play });
const lengthOf = (tune: Tune): number => tune.reduce((sum, [seconds]) => sum + seconds, 0);
const liftsOf = (tune: Tune): readonly Lift[] => tune.map(([, overtone], index) => ({ at: startsOf(tune)[index]!, overtone }));
const startsOf = (tune: Tune): readonly number[] => tune.map((_, index) => lengthOf(tune.slice(0, index)));

function plucked({ context, random, workshop }: Stage, into: AudioNode, instrument: Instrument, at: number, pitch: number, strength: number, holds: number, slidesCents = 0): Cue {
  return cue(at, () => playBlend(context, into, workshop, { ...instrument, holds }, { at, seconds: holds, pitches: [pitch], strength, mood: RESTED_MOOD, vibrato: 'closing', touch: { leansCents: 0, slidesCents, cloud: 0 } }, random() - 0.5, handsOf(1, random)));
}

function tanpura({ context, workshop, place }: Stage, seconds: number, every: number): readonly Cue[] {
  const strings = place(2.2, 0.25);
  const pitches = [LOW_E, SA, SA, LOW_A] as const;
  return Array.from({ length: Math.floor((seconds - 6) / every) }, (_, index) => cue(index * every, () => playDrone(context, strings, workshop, { at: index * every + 0.1, seconds: 5.5, pitches: [pitches[index % 4]!], strength: 0.8 })));
}

const BEAT = 1.5;
const TOP_HERTZ = { voice: 150, whistle: 600 } as const;
const [ENDARO_BEGINS, ROUND] = [5, 8 * BEAT];

const THROAT_ROUNDS: readonly (readonly [strength: number, overtones: Tune])[] = [
  [0, []],
  [0.55, [[3, 8], [1.5, 9], [3, 8], [3, 6], [1.5, 8]]],
  [0.65, [[1.5, 8], [1.5, 9], [1.5, 12], [1.5, 9], [3, 8], [1.5, 6], [1.5, 8]]],
  [0.75, [[1.5, 8], [1.5, 9], [1.5, 12], [1.5, 9], [1.5, 8], [1.5, 6], [1.5, 6], [1.5, 8]]],
  [0.8, [[3, 8], [1.5, 9], [4.5, 12], [2, 9], [1.5, 8]]],
];

const endaro: Scene = [74, 1838, (stage) => {
  const { context, workshop, noise, place, repeats } = stage;
  const [voice, shadow, ground, throat] = [place(1.9, 0.35), place(0.6, 0.5), place(1, 0), place(1.15, 0.4)];
  repeats(voice, BEAT / 2, TOP_HERTZ.voice);
  repeats(throat, BEAT / 2, TOP_HERTZ.whistle);
  return [
    ...tanpura(stage, 72, BEAT),
    ...ENDARO.flatMap((line, round) => {
      const swept = sweptOf(line);
      const begins = ENDARO_BEGINS + round * ROUND;
      const [strength, overtones] = THROAT_ROUNDS[round]!;
      const from = begins + silenceBefore(swept) * BEAT;
      const notes = joined(swept).map(([beats, pitch]) => [beats * BEAT, pitch] as const);
      const seconds = notes.reduce((sum, [held]) => sum + held, 0);
      const starts = notes.map((_, index) => from + notes.slice(0, index).reduce((sum, [held]) => sum + held, 0));
      const sung = sungOf(notes, null, [0, 0], 0.6);
      return [
        cue(from, () => playSinger(context, voice, workshop, noise, { at: from, seconds, pitches: [SA], strength: 0.75 + 0.06 * round, mood: RESTED_MOOD, sung })),
        ...(round === 0 ? [] : notes.flatMap(([held, pitch], index) => (held < BEAT / 3 ? [] : [plucked(stage, shadow, INSTRUMENTS.strings, starts[index]!, pitch, 0.3 + 0.08 * round, held * 0.7)]))),
        ...(strength === 0 ? [] : [cue(begins, () => playThroats(context, throat, workshop, { at: begins, seconds: lengthOf(overtones) + 1.5, hertz: hertzOf(LOW_A), strength, chest: 1, lifts: liftsOf(overtones) }))]),
        ...(round < 2 ? [] : [cue(from, () => playPad(context, ground, workshop, 'shadow', { at: from, seconds: ROUND, pitches: [LOW_A, LOW_E], strength: 0.8 + 0.3 * round, mood: RESTED_MOOD }))]),
      ];
    }),
  ];
}];

const BOWL: Instrument = { layers: [{ kind: 'keys', share: 0.5, octave: 0, ratio: 2.71, shakes: 0.18, dulls: 2.5 }, { kind: 'analog', share: 0.6, octave: 0, from: 'round', to: 'round', apartCents: 9 }, { kind: 'analog', share: 0.3, octave: -1, from: 'round', to: 'hollow', apartCents: 6 }], filter: { rests: 2.6, opens: 2, closes: 3 }, attack: 0.03, rings: 9, level: 1 };

const SYLLABLES: readonly (readonly [seconds: number, overtone: number])[] = [[7, 10], [5, 12], [5, 9], [5, 12], [5, 8], [8, 10]];
const MANTRA_TUNE: Tune = [[5, 24], [2.2, 26], [4.6, 28], [2.4, 26], [2.4, 24], [2.6, 21], [4.4, 19], [2.6, 21], [8, 24]];
const MONKS = [-0.7, -0.35, 0, 0.35, 0.7] as const;

const chant: Scene = [96, 108, (stage) => {
  const { context, workshop, noise, place } = stage;
  const [monks, horns, bowls, voice] = [place(1.2, 0.35), place(0.8, 0.15), place(1.2, 0.7), place(2.4, 0.7)];
  const syllablesFrom = (starts: number): readonly Cue[] => SYLLABLES.map(([seconds, overtone], index) => {
    const at = starts + SYLLABLES.slice(0, index).reduce((sum, [held]) => sum + held, 0);
    return cue(at, () => MONKS.forEach((aside, singer) => playHum(context, monks, workshop, { at: at + 0.09 * singer, seconds: seconds * 1.12, hertz: hertzOf(0), level: 0.12, lifts: [{ at: 0, overtone: Math.max(6, overtone - 3) }, { at: 0.4, overtone }], glides: 1.6, steady: [[5, 2]], sharpness: 14, lifted: 13, chest: 0.13, aside, offCents: 5 * aside + 2 * singer })));
  });
  const horn = (at: number, seconds: number, pitches: readonly [number, ...number[]], strength: number): Cue => cue(at, () => playBrass(context, horns, workshop.shapes, { at, seconds, pitches, strength, mood: RESTED_MOOD }));
  const sings = (at: number): Cue => cue(at, () => playSinger(context, voice, workshop, noise, { at, seconds: lengthOf(MANTRA_TUNE), pitches: [SA], strength: 0.8, mood: RESTED_MOOD, sung: sungOf(MANTRA_TUNE.map(([seconds, pitch]) => [seconds, pitch]), 2, [0, 0], 0.7) }));
  return [
    ...([[0.3, LOW_A + 12], [8, LOW_E + 12], [23, LOW_A + 12], [38, HIGH_A], [46, LOW_E + 12], [61, LOW_A + 12], [82, LOW_A + 12]] as const).map(([at, pitch]) => plucked(stage, bowls, BOWL, at, pitch, 0.75, 0.4)),
    horn(2, 10, [0], 0.9), horn(3.5, 9, [LOW_A], 0.6), horn(40, 9, [0], 0.9), horn(41, 9, [LOW_A, LOW_E], 0.6), horn(76, 12, [0], 0.9), horn(77, 11, [LOW_A], 0.6),
    ...syllablesFrom(9), ...syllablesFrom(46), sings(47),
  ];
}];

const LONG_SONG: Tune = [[1.2, 19], [5.6, 24, 1], [0.9, 27], [1.1, 29], [6.4, 31, 1], [0.7, 34], [3.4, 36, 0.6], [0.8, 34], [1, 31], [4.6, 29, 1], [0.8, 31], [0.9, 29], [1, 27], [6.6, 24, 0.7]];
const ANSWER: Tune = [[1, 24], [4.8, 31, 1], [0.8, 34], [6, 36, 1], [0.7, 39], [1.2, 36], [0.9, 34], [4.4, 31, 1], [0.9, 29], [1, 27], [0.9, 29], [1.2, 27], [7, 24, 0.7]];
const WHISTLE: Tune = [[2.4, 12], [1.2, 10], [1.2, 9], [2.4, 8], [1.2, 9], [1.2, 10], [2.4, 9], [2.4, 6], [1.2, 8], [1.2, 9], [3.6, 8]];

export function pulsesOf(tune: Tune): readonly number[] {
  const starts = startsOf(tune);
  return Array.from({ length: Math.ceil(lengthOf(tune) * BENDS_PER_SECOND) }, (_, index) => {
    const at = index / BENDS_PER_SECOND;
    const now = starts.findLastIndex((start) => start <= at);
    const [held, , pulses = 0] = tune[now]!;
    const share = (at - starts[now]!) / held;
    return 95 * pulses * Math.sin(Math.PI * Math.max(0, Math.min(1, (share - 0.35) / 0.5))) * Math.sin(2 * Math.PI * PULSE_HERTZ * at);
  });
}

const steppe: Scene = [98, 1206, (stage) => {
  const { context, workshop, noise, place } = stage;
  const [voice, fiddle, throat] = [place(1.9, 0.6), place(1, 0.35), place(1.15, 0.4)];
  const sings = (at: number, tune: Tune): readonly Cue[] => [
    cue(at, () => playSinger(context, voice, workshop, noise, { at, seconds: lengthOf(tune), pitches: [SA], strength: 0.85, mood: RESTED_MOOD, sung: sungOf(tune.map(([seconds, pitch]) => [seconds, pitch]), null, pulsesOf(tune), 0.8) })),
    ...tune.flatMap(([seconds, pitch], index) => (seconds < 1 ? [] : [plucked(stage, fiddle, INSTRUMENTS.strings, at + startsOf(tune)[index]! + 0.35, pitch - 12, 0.6, seconds * 0.75, 90)])),
  ];
  const drones = Array.from({ length: 12 }, (_, index) => cue(index * 8, () => playPad(context, fiddle, workshop, 'shadow', { at: index * 8, seconds: 14, pitches: index % 3 === 2 ? [LOW_A, LOW_A + 5] : [LOW_A, LOW_E], strength: 1.3, mood: RESTED_MOOD })));
  const throatSings = (at: number): Cue => cue(at, () => playThroats(context, throat, workshop, { at, seconds: lengthOf(WHISTLE) + 1.5, hertz: hertzOf(LOW_A), strength: 1, chest: 0.3, lifts: liftsOf(WHISTLE) }));
  const opens: Tune = [[2.4, 12], [1.2, 15], [2.6, 19], [1.2, 17], [3, 12]];
  return [
    ...drones.filter(({ at }) => at < 86),
    ...opens.map(([seconds, pitch], index) => plucked(stage, fiddle, INSTRUMENTS.strings, 1 + startsOf(opens)[index]!, pitch, 0.8, seconds * 0.8, 120)),
    ...sings(11.5, LONG_SONG), throatSings(42), ...sings(63, ANSWER),
  ];
}];

const FLUTE_TUNE: Tune = [[3.4, 33], [0.5, 31], [0.6, 28], [3, 31], [1.2, 28], [0.5, 26], [4.4, 21], [2, 21], [0.6, 24], [0.6, 26], [3.6, 28], [0.5, 31], [2.6, 33], [0.6, 31], [0.6, 28], [1.4, 26], [0.5, 24], [5.6, 21]];
const CEDAR: Instrument = { ...INSTRUMENTS.flute, layers: [{ kind: 'analog', share: 0.75, octave: 0, from: 'hollow', to: 'round', apartCents: 3 }, { kind: 'grains', share: 0.75, octave: 0, texture: 'air' }], attack: 0.09, rings: 0.9 };

const flute: Scene = [50, 21, (stage) => {
  const { context, workshop, place } = stage;
  const [cedar, wind] = [place(2.6, 0.75), place(1, 0.2)];
  const starts = startsOf(FLUTE_TUNE);
  return [
    ...FLUTE_TUNE.map(([seconds, pitch], index) => plucked(stage, cedar, CEDAR, 3 + starts[index]!, pitch, 0.8, seconds * 0.85, index % 4 === 0 ? 140 : 40)),
    ...[0, 12, 24, 36].map((at) => cue(at, () => playPad(context, wind, workshop, 'shadow', { at, seconds: 14, pitches: [9, 16], strength: 1.6, mood: RESTED_MOOD }))),
  ];
}];

const SCENES = { endaro, chant, steppe, flute } as const;

export const recordOldSong = (name: keyof typeof SCENES): Recorded => perform(...SCENES[name]);
