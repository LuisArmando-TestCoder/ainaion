/** @central Debussy, La cathédrale engloutie, bars 14 to 41 (Durand, 1910), written out note by note. A bar holds six quarter beats. `role` names what a line does in the music, so that an instrument can be chosen for it elsewhere. UNDERSUNG is not Debussy's: it is a two-toned throat voice on his bass notes, and its overtones follow his melody. */
export type Role = 'ground' | 'tide' | 'bells' | 'walls' | 'light' | 'tune' | 'chorale' | 'pedal';

export interface Written {
  readonly bar: number;
  readonly role: Role;
  readonly beat: number;
  readonly lasts: number;
  readonly midis: readonly number[];
}

type Line = readonly [role: Role, ...notes: readonly (readonly [beat: number, lasts: number, names: string])[]];

const BASE: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const BENT: Readonly<Record<string, number>> = { '#': 1, b: -1, '': 0 };

export function midiOf(name: string): number {
  const [, letter = '', bent = '', octave = ''] = /^([A-G])([#b]?)(\d)$/.exec(name) ?? [];
  if (!letter) throw new Error(`${name} is not a note`);
  return BASE[letter]! + BENT[bent]! + 12 * (Number(octave) + 1);
}

const TRIPLET = 1 / 3;
const [B_LOW, B_MID, B_TOP] = ['D#3 B3 D#4 F#4', 'F#3 C#4 D#4 G#4', 'D#4 F#4 B4 D#5'] as const;
const [E_LOW, E_MID, E_TOP] = ['Bb3 F4 G4 Bb4', 'C4 Eb4 G4 C5', 'F4 G4 Bb4 F5'] as const;

const fromSecondBeat = (...chords: readonly string[]): Line => ['walls', ...chords.map((names, index) => [index + 1, 1, names] as const)];
const inTriplets = (names: string): Line => ['tide', ...names.split(' ').flatMap((name, index) => (name === '.' ? [] : [[index * TRIPLET, TRIPLET, name] as const]))];

const B_WAVE = 'B1 F#2 B1 F#2 B1 F#2 F#3 G#3 F#3 B2 . F#2 B1 F#2 B1 F#2';
const B_LIGHT: Line = ['light', [0, 6, 'F#5 G#5 D#6 G#6'], [0, 6, 'F#3 G#3 B3 F#4 G#4']];
const TURN: Line = ['tide', [3, 1, 'Eb3 G3'], [3, 0.25, 'D4'], [3.25, 0.25, 'C4'], [3.5, 0.5, 'Bb3']];
const E_FALLS = '. . . . . . . . . . . . . Bb2 Eb2 . Bb1 Eb1';

const octavesFalling = (from: number): Line => [
  'tide',
  [from, 1, 'G3 Bb3'],
  [from, 0.25, 'F3 F4'],
  [from + 0.25, 0.25, 'Eb3 Eb4'],
  [from + 0.5, 0.25, 'D3 D4'],
  [from + 0.75, 0.25, 'C3 C4'],
  [from + 4 * TRIPLET, TRIPLET, 'Bb2 Bb3'],
  [from + 5 * TRIPLET, 2 * TRIPLET, 'Eb2 Eb3'],
  [from + 7 * TRIPLET, TRIPLET, 'Bb1 Bb2'],
  [from + 8 * TRIPLET, TRIPLET, 'Eb1 Eb2'],
];

const PARALLEL: Readonly<Record<string, readonly [root: string, third: number]>> = { Am: ['A3', 3], Bb: ['Bb3', 4], C: ['C4', 4], Dm: ['D4', 3], Em: ['E4', 3], F: ['F4', 4], G: ['G4', 4], Gm: ['G4', 3], 'Bb+': ['Bb4', 4] };

export function parallelTriad(name: string): readonly number[] {
  const [rootName, third] = PARALLEL[name]!;
  const root = midiOf(rootName);
  return [root - 17, root - 12, root - 12 + third, root - 5, root, root + third, root + 7, root + 12];
}

type Chord = readonly [beat: number, lasts: number, name: string];
type Bar = { readonly lines?: readonly Line[]; readonly chorale?: readonly Chord[] };

const PEDAL_AGAIN: Line = ['pedal', [2, 4, 'C2']];
const RESTS_ON_C: Bar = { lines: [PEDAL_AGAIN], chorale: [[0, 4, 'C'], [4, 2, 'Am']] };
const CLIMBS: Bar = { chorale: [[0, 2, 'Bb'], [2, 2, 'Dm'], [4, 2, 'F']] };

const BARS: Readonly<Record<number, Bar>> = {
  14: {
    lines: [
      ['ground', [0, 12, 'C1 G1 C2']],
      ['light', [0, 6, 'B4 E5 B5']],
      ['bells', [1, 1, 'D4 G4 D5'], [2, 1, 'E4 A4 E5'], [3, 1, 'B4 E5 B5'], [4, 1, 'D5 G5 D6'], [5, 1, 'E5 A5 E6'], [1, 1, 'G2 D3 A3'], [2, 2, 'A2 E3 B3'], [4, 1, 'G2 D3 A3'], [5, 2, 'A2 E3 B3']],
    ],
  },
  15: {
    lines: [
      ['ground', [0, 6, 'C1 G1 C2']],
      ['bells', [0, 1, 'B5 E6 B6'], [1, 1, 'E5 A5 E6'], [2, 1, 'D5 G5 D6'], [3, 1, 'B4 E5 B5'], [4, 1, 'E4 A4 E5'], [5, 1, 'D4 G4 D5'], [1, 1, 'G2 D3 A3'], [2, 2, 'A2 E3 B3'], [4, 1, 'G2 D3 A3'], [5, 1, 'A2 E3 B3']],
    ],
  },
  16: { lines: [['ground', [0, 6, 'B0']], inTriplets(`B1 F#2 ${B_WAVE}`), ['tide', [3, 1, 'B3']], fromSecondBeat(B_LOW, B_MID, B_TOP, B_MID, B_LOW)] },
  17: { lines: [B_LIGHT, inTriplets(`. B0 ${B_WAVE}`), ['tide', [3, 1, 'B3']], fromSecondBeat(B_LOW, B_MID, B_TOP, B_MID, B_LOW)] },
  18: { lines: [B_LIGHT, inTriplets(`. B0 ${B_WAVE}`), ['tide', [3, 1, 'B3']], fromSecondBeat(B_LOW, B_MID, B_TOP, B_LOW, B_MID)] },
  19: { lines: [['ground', [0, 6, 'Eb1']], ['light', [0, 6, 'Eb5 Bb5 Eb6']], inTriplets('Eb1 Eb2 Bb2 . Bb2 Eb3 . Eb3 Bb3'), TURN, inTriplets(E_FALLS), fromSecondBeat(E_LOW, E_MID, E_TOP, E_LOW, E_MID)] },
  20: {
    lines: [
      ['ground', [0, 4, 'Eb1']],
      ['light', [0, 1, 'G4 Bb4 Eb5 G5']],
      ['tide', [0, 1, 'G3 Bb3'], [0, 1 / 6, 'F4'], [1 / 6, 1 / 6, 'Eb4'], [1 / 3, 1 / 6, 'D4'], [0.5, 0.5, 'C4'], [2.75, 0.25, 'Eb1 F2']],
      inTriplets('. . . . Eb3 Bb2 . Eb2 Bb1'),
      TURN,
      inTriplets(E_FALLS),
      fromSecondBeat(E_LOW, E_MID, E_TOP, E_LOW, E_MID),
    ],
  },
  21: { lines: [['light', [0, 1, 'G4 Bb4 G5'], [3, 1, 'G4 Bb4 G5']], ['walls', [1, 1, E_LOW], [2, 1, E_MID], [4, 1, E_LOW], [5, 1, E_MID]], octavesFalling(0), octavesFalling(3)] },
  22: { lines: [['ground', [0, 6, 'G1 D2 G2']], ['light', [0, 6, 'G5 D6 G6']], ['walls', [2, 4, 'C4 D4 C5 D5']], ['tune', [2, 2, 'G3 G4 G5'], [4, 2, 'A3 A4 A5']]] },
  23: { lines: [['light', [0, 6, 'D5 G5 C6 D6']], ['walls', [0, 2, 'D4 F4 G4 A4 C5'], [2, 4, 'C4 D4 F4'], [4, 2, 'F5 A5']], ['tune', [2, 2, 'G3 G4'], [4, 2, 'A3 A4'], [3, 1, 'D5 D6'], [4, 1, 'C5 C6'], [5, 1, 'B4 B5']]] },
  24: {
    lines: [
      ['walls', [0, 4, 'D5 F5'], [0, 2, 'D4 F4 G4 A4 C5 D5'], [2, 4, 'C4 D4 F4']],
      ['tune', [0, 1, 'A4 A5'], [1, 1, 'B4 B5'], [2, 1, 'A4 A5'], [3, 1, 'G4 G5'], [4, 1, 'F4 F5'], [5, 1, 'E4 E5'], [2, 2, 'G3 G4'], [4, 2, 'A3 A4']],
    ],
  },
  25: { lines: [['walls', [0, 2, 'D4 F4 G4 A4 C5 D5'], [2, 4, 'A3 D4 F4']], ['tune', [2, 2, 'G3 G4'], [4, 2, 'A3 A4'], [3, 1, 'D2 D3'], [4, 1, 'C2 C3'], [5, 1, 'B1 B2']]] },
  26: { lines: [['walls', [0, 2, 'C4 D4 F4 G4 A4 D5'], [2, 4, 'A3 C4 D4 F4']], ['tune', [2, 2, 'G3 G4'], [4, 2, 'A3 A4'], [0, 1, 'A1 A2'], [1, 1, 'B1 B2'], [2, 1, 'A1 A2'], [3, 1, 'G1 G2'], [4, 1, 'F1 F2'], [5, 1, 'E1 E2']]] },
  27: { lines: [['walls', [0, 2, 'C4 D4 F4 G4 A4 D5']], ['tune', [0, 1, 'D1 D2'], [1, 1, 'C2 C3'], [2, 1, 'A1 A2'], [3, 1, 'G1 G2'], [4, 1, 'F1 F2'], [4, 2, 'G2'], [5, 1, 'C1 D2']]] },
  28: { lines: [['pedal', [0, 6, 'C2']]], chorale: [[2, 2, 'C'], [4, 2, 'Dm']] },
  29: { chorale: [[0, 3, 'G'], [3, 1, 'F'], [4, 1, 'Em'], [5, 1, 'Dm']] },
  30: { chorale: [[0, 2, 'Dm'], [2, 2, 'Am'], [4, 3, 'Em']] },
  31: { chorale: [[1, 1, 'F'], [2, 3, 'Dm'], [5, 1, 'C']] },
  32: RESTS_ON_C,
  33: CLIMBS,
  34: RESTS_ON_C,
  35: CLIMBS,
  36: { lines: [PEDAL_AGAIN], chorale: [[0, 3, 'Gm'], [3, 1, 'F'], [4, 1, 'Gm'], [5, 1, 'Bb+']] },
  37: { lines: [PEDAL_AGAIN, ['chorale', [4, 2, 'E3 A3 C4 E4 A4 C5 E5 G5']]], chorale: [[0, 4, 'Gm']] },
  38: { lines: [PEDAL_AGAIN], chorale: [[0, 4, 'F'], [4, 4, 'F']] },
  39: { chorale: [[2, 2, 'Dm'], [4, 2, 'Em']] },
  40: { lines: [PEDAL_AGAIN, ['tune', [2, 2, 'C4'], [4, 2, 'D4']]], chorale: [[0, 12, 'C']] },
  41: { lines: [['tune', [0, 2, 'G4'], [2, 2, 'C5'], [4, 2, 'D5']]] },
};

export const CATHEDRAL: readonly Written[] = Object.entries(BARS).flatMap(([name, { lines = [], chorale = [] }]) => [
  ...lines.flatMap(([role, ...notes]) => notes.map(([beat, lasts, names]) => ({ bar: Number(name), role, beat, lasts, midis: names.split(' ').map(midiOf) }))),
  ...chorale.map(([beat, lasts, chord]) => ({ bar: Number(name), role: 'chorale' as const, beat, lasts, midis: parallelTriad(chord) })),
]);

interface Undersung {
  readonly from: number;
  readonly to: number;
  readonly bass: string;
  readonly lifts: readonly (readonly [bar: number, beat: number, overtone: number])[];
}

export const UNDERSUNG: readonly Undersung[] = [
  { from: 14, to: 15, bass: 'C2', lifts: [[14, 0, 6], [14, 3, 9], [15, 0, 10], [15, 3, 9]] },
  { from: 16, to: 18, bass: 'B1', lifts: [[16, 0, 6], [16, 3, 10], [17, 0, 8], [17, 3, 10], [18, 0, 9], [18, 3, 12]] },
  { from: 19, to: 21, bass: 'Eb2', lifts: [[19, 0, 6], [19, 3, 9], [20, 0, 8], [20, 3, 9], [21, 0, 10], [21, 3, 12]] },
  { from: 22, to: 23, bass: 'G2', lifts: [[22, 0, 6], [22, 2, 8], [22, 4, 9], [23, 0, 9], [23, 2, 8]] },
  { from: 28, to: 33, bass: 'C2', lifts: [[28, 0, 6], [28, 2, 8], [28, 4, 9], [29, 0, 12], [29, 4, 10], [29, 5, 9], [30, 2, 8], [30, 4, 10], [31, 1, 8], [31, 2, 9], [31, 5, 8], [32, 4, 10], [33, 0, 9], [33, 4, 8]] },
  { from: 34, to: 41, bass: 'C2', lifts: [[34, 0, 8], [34, 4, 10], [35, 0, 9], [35, 4, 8], [36, 0, 12], [36, 3, 8], [36, 4, 12], [36, 5, 9], [37, 0, 12], [38, 0, 8], [39, 2, 9], [39, 4, 10], [40, 0, 8], [40, 4, 9], [41, 0, 12], [41, 2, 8], [41, 4, 9]] },
];
