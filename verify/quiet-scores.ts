/** @central Two quiet French pieces, written out note by note. SATIE is the Gymnopédie No. 1 (1888), its first 39 bars of three quarter beats. SNOW is Debussy, Des pas sur la neige (Durand, 1910), bars 1 to 7 and then 26 to 36, bars of four quarter beats; `steps` is the figure that never stops walking. A note is written once and lasts as long as its ties. */
import { midiOf } from './cathedral-score.ts';

export type QuietRole = 'ground' | 'chords' | 'steps' | 'tune' | 'light';

export interface QuietNote {
  readonly bar: number;
  readonly role: QuietRole;
  readonly beat: number;
  readonly lasts: number;
  readonly midis: readonly number[];
}

type Line = readonly [role: QuietRole, ...notes: readonly (readonly [beat: number, lasts: number, names: string])[]];
type Bars = Readonly<Record<number, readonly Line[]>>;

const written = (bars: Bars): readonly QuietNote[] =>
  Object.entries(bars).flatMap(([bar, lines]) => lines.flatMap(([role, ...notes]) => notes.map(([beat, lasts, names]) => ({ bar: Number(bar), role, beat, lasts, midis: names.split(' ').map(midiOf) }))));

const SWING = [['G2', 'B3 D4 F#4'], ['D2', 'A3 C#4 F#4']] as const;
const WALTZ: readonly (readonly [bass: string, chord: string])[] = [
  ...Array.from({ length: 16 }, (_, bar) => SWING[bar % 2]!),
  ['F#2', 'A3 C#4 F#4'], ['B1', 'B3 D4 F#4'], ['E2', 'G3 B3'], ['E2', 'B3 D4 G4'], ['D2', 'F3 A3 D4'],
  ['A1', 'A3 C4 E4'], ['D2', 'G3 B3 E4'], ['D2', 'D3 G3 B3 E4'], ['D2', 'C3 E3 A3 D4'], ['D2', 'C3 F#3 A3 D4'], ['D2', 'A3 C4 F4'], ['D2', 'A3 C4 E4'], ['D2', 'D3 G3 B3 E4'], ['D2', 'C3 E3 A3 D4'], ['D2', 'C3 F#3 A3 D4'],
  ['E2', 'B3 E4 G4'], ['F#2', 'A3 C#4 F#4'], ['B1', 'B3 D4 F#4'], ['E2', 'C#4 E4 A4'], ['E2', 'A3 C#4 F#4 A4'],
];

const inThree = (names: string): Line => ['tune', ...names.split(' ').map((name, beat) => [beat, 1, name] as const)];
const held = (name: string, bars = 1): Line => ['tune', [0, 3 * bars, name]];
const OPENS: Line = ['tune', [1, 1, 'F#5'], [2, 1, 'A5']];

const SATIE_TUNE: Readonly<Record<number, Line>> = {
  5: OPENS, 6: inThree('G5 F#5 C#5'), 7: inThree('B4 C#5 D5'), 8: held('A4'), 9: held('F#4', 4),
  13: OPENS, 14: inThree('G5 F#5 C#5'), 15: inThree('B4 C#5 D5'), 16: held('A4'), 17: held('C#5'), 18: held('F#5'), 19: held('E4', 3),
  22: inThree('A4 B4 C5'), 23: inThree('E5 D5 B4'), 24: inThree('D5 C5 B4'), 25: ['tune', [0, 5, 'D5']], 26: ['tune', [2, 1, 'D5']],
  27: inThree('E5 F5 G5'), 28: inThree('A5 C5 D5'), 29: inThree('E5 D5 B4'), 30: ['tune', [0, 5, 'D5']], 31: ['tune', [2, 1, 'D5']],
  32: held('G5'), 33: held('F#5'), 34: inThree('B4 A4 B4'), 35: inThree('C#5 D5 E5'), 36: inThree('C#5 D5 E5'), 37: held('F#4'),
};

export const SATIE: readonly QuietNote[] = [
  ...WALTZ.flatMap(([bass, chord], index) => written({ [index + 1]: [['ground', [0, 3, bass]], ['chords', [1, 2, chord]]] })),
  ...Object.entries(SATIE_TUNE).flatMap(([bar, line]) => written({ [bar]: [line] })),
  ...written({
    37: [['ground', [0, 3, 'E2']], ['chords', [1, 1, 'B2 A3 D4'], [2, 1, 'E3 B3 D4 G4']]],
    38: [['ground', [0, 3, 'A2']], ['chords', [0, 3, 'G3 C4 E4 A4']], ['tune', [0, 3, 'C5']]],
    39: [['ground', [0, 3, 'D2 A2 D3']], ['chords', [0, 3, 'D4 F#4 A4']], ['tune', [0, 3, 'D5']]],
  }),
];

const SHORT = 1 / 6;
const THIRD = 1 / 3;
const [ONE, TWO]: readonly [Line, Line] = [['steps', [0, 2, 'D4'], [SHORT, 2 - SHORT, 'E4']], ['steps', [2, SHORT, 'E4'], [2 + SHORT, 2 - SHORT, 'F4']]];
const WALKS: readonly Line[] = [ONE, TWO, ['steps', [2, 2, 'D4']]];
const highSteps = (rings: number): readonly Line[] => [
  ['light', [0, SHORT, 'D6'], [SHORT, 2 - SHORT, 'E6'], [2, SHORT, 'E6'], [2 + SHORT, 2 - SHORT + rings, 'F6']],
  ['steps', [0, 2, 'D5'], [SHORT, 2 - SHORT, 'E5'], [2, SHORT, 'E5'], [2 + SHORT, 2 - SHORT + rings, 'F5']],
];
const CLIMB: Line = ['chords', [1, 0.5, 'C#5'], [1.5, 0.5, 'Bb4'], [3, 0.5, 'Bb4']];

export const SNOW: readonly QuietNote[] = written({
  1: WALKS,
  2: [...WALKS, ['tune', [1, 2, 'Bb4'], [3, 0.5, 'C5'], [3.5, 0.5, 'D5']]],
  3: [...WALKS, ['tune', [1, 1, 'E5'], [2, THIRD, 'D5'], [2 + THIRD, THIRD, 'C5'], [2 + 2 * THIRD, THIRD, 'Bb4'], [3, 2, 'G4']]],
  4: [...WALKS, ['tune', [1, 1, 'C5'], [2, 2, 'A4']]],
  5: [ONE, TWO, ['chords', [0, 2, 'G2 D3 B3'], [2, 2, 'F2 C3 A3']], ['tune', [1, 1, 'A4'], [3, 1, 'B4']]],
  6: [ONE, TWO, ['chords', [0, 2, 'E2 B2 G3'], [2, 2.5, 'D2 A2 F3 A3']], ['tune', [1, 1, 'C5'], [3, 0.5, 'D5'], [3.5, 1.5, 'E5']]],
  7: [['chords', [0, 0.5, 'A3']], ['tune', [1, THIRD, 'C5'], [1 + THIRD, THIRD, 'A4'], [1 + 2 * THIRD, THIRD, 'G4'], [2, 1, 'E4'], [3, 1, 'C4']]],
  26: [ONE, TWO, ['chords', [0, 2, 'G3 Bb3'], [2, 2, 'Gb3 A3 Db4']]],
  27: [ONE, TWO, ['chords', [0, 2, 'F3 G#3'], [2, 2, 'D2 A2 F3']], ['tune', [0, 1, 'C4'], [1, 1, 'B3'], [2, 1, 'A3'], [3, 2, 'C4']]],
  28: [ONE, TWO, ['chords', [0, 2, 'F3'], [0, 5.5, 'Ab3'], [2, 3.5, 'Cb4']], ['tune', [1, 1, 'B3'], [3, 0.5, 'Eb5'], [3.5, 1, 'Cb5']]],
  29: [['chords', [1.5, 0.5, 'Cb4 Eb4 Ab4'], [2, 0.5, 'Bb3 Db4 Gb4'], [2.5, 0.5, 'Db4 F4 Bb4'], [3, 1, 'Ab3 Cb4 F4']], ['tune', [0.5, 0.5, 'Db5'], [1, 0.5, 'Bb4'], [1.5, 1.5, 'Ab4'], [3, 0.5, 'Eb5'], [3.5, 1, 'Cb5']]],
  30: [['chords', [0, 1, 'Bb3 D4 Gb4'], [1, 1, 'Cb4 E4 Ab4'], [2, 1, 'D4 F4 Bb4'], [3, 1, 'E4 Gb4 Cb5']], ['tune', [0.5, 0.5, 'Db5'], [1, 0.5, 'Eb5'], [1.5, 1.5, 'F5'], [3, 0.5, 'Cb6'], [3.5, 1, 'Ab5']]],
  31: [['chords', [0, 1, 'F4 Ab4 Db5'], [1, 1, 'Ab4 Cb5 Eb5'], [2, 1, 'Db5 F5 Ab5'], [3, 0.5, 'F5'], [3.5, 0.5, 'Db5']], ['tune', [1, 0.5, 'Ab5'], [1.5, 1, 'F5'], [3, 1, 'F5 Ab5 Db6']]],
  32: [...highSteps(0), CLIMB, ['chords', [2, 2, 'D5'], [3.5, 0.5, 'G4']]],
  33: [...highSteps(3), CLIMB, ['chords', [2, 5, 'D5'], [3.5, 2.5, 'G4']], ['steps', [0.5, 1.5, 'E5'], [2.5, 1.5, 'F5']]],
  34: [['chords', [0, 3, 'Bb4']], ['tune', [2, 1, 'D4'], [3, 1, 'G3']]],
  35: [['ground', [0, 1, 'D3'], [1, 1, 'G2'], [2, 1, 'D2'], [3, 1, 'G1']]],
  36: [['ground', [0, 4, 'D1 A1']], ['light', [0, 4, 'F5 D6 F6']]],
});
