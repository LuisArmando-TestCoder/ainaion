/** @central Every song of the world and its rules; change the music here. `feels` is its emotion, and emotions.ts says what that does to it. `sings` is the raga of its singer and the note he calls Sa. `scale` holds the notes a song may use, `harmonies` the two chords it swings between, `paces` its tempo and the one it takes when the song before it already has the first. `speaks` says how many of the 64 ticks of a bar the high phrase may take; what is left belongs to the voice in the middle. The four `sections` of a theme are written by `part`: the finest grid their notes may start on, how many ornaments use it, how the phrase turns, how often the middle voice answers and which end of the phrase is played with vibrato, by as many `players` as the song has. `isLedByDrone` leaves the melody to one slow voice over the drone (led.ts); such a song calls A its Sa, where every ratio is pure. `choir` says how readily voices join. Only the ship and the white giant may have a `machine`: drums, arpeggios and saw basses; `ducks` is how far a kick pushes the bass down. Everywhere else the type forbids it. */
import type { Emotion } from './emotions.ts';
import type { Grid, Pace } from './meter.ts';
import type { Singing } from './raga.ts';
import type { PitchClass } from './tuning.ts';

export type Vibrato = 'none' | 'start' | 'end' | 'both';
export type Turn = 'plain' | 'answer' | 'mirror' | 'lift' | 'backwards';
export type Timbre = 'harp' | 'glass' | 'crystal' | 'bell' | 'flute' | 'panpipe' | 'whistle' | 'celesta' | 'marimba' | 'guitar' | 'strings' | 'hushed' | 'spore' | 'choir' | 'synth';

export interface Section {
  readonly finest: Grid;
  readonly ornaments: number;
  readonly turn: Turn;
  readonly answers: number;
  readonly vibrato: Vibrato;
}

export type InFour<T> = readonly [T, T, T, T];

export interface Machine {
  readonly kicks: InFour<readonly number[]>;
  readonly snares: InFour<readonly number[]>;
  readonly hats: InFour<readonly number[]>;
  readonly bass: InFour<readonly number[]>;
  readonly arpeggio: InFour<Grid | null>;
  readonly caress: number;
  readonly ducks: number;
  readonly louder: number;
}

interface AnySong {
  readonly feels: Emotion;
  readonly sings: Singing | null;
  readonly seed: number;
  readonly scale: readonly PitchClass[];
  readonly harmonies: readonly [readonly PitchClass[], readonly PitchClass[]];
  readonly paces: readonly [Pace, Pace];
  readonly players: 1 | 2 | 3 | 5;
  readonly timbre: Timbre;
  readonly from: number;
  readonly notes: readonly [fewest: number, most: number];
  readonly speaks: number;
  readonly sections: InFour<Section>;
  readonly choir: number;
  readonly levels: { readonly high: number; readonly middle: number; readonly brass: number };
  readonly echo: number;
  readonly arrivesInBars: number;
  readonly isUrgent?: boolean;
  readonly isLedByDrone?: boolean;
}

export interface LandSong extends AnySong {
  readonly machine?: never;
}

export interface MachineSong extends AnySong {
  readonly machine: Machine;
}

export type Song = LandSong | MachineSong;

const A4 = 36;
const E5 = 43;
const BEATS = [0, 16, 32, 48] as const;
const EIGHTHS = [0, 8, 16, 24, 32, 40, 48, 56] as const;
const TRAP_HATS = [...EIGHTHS, 58, 60, 62] as const;
const ROLLING_HATS = [0, 8, 16, 20, 24, 32, 40, 44, 46, 48, 56, 57, 58, 59, 60, 61, 62, 63] as const;
const NONE: InFour<readonly number[]> = [[], [], [], []];

const part = (finest: Grid, ornaments: number, turn: Turn, answers: number, vibrato: Vibrato = 'none'): Section => ({ finest, ornaments, turn, answers, vibrato });

const LAND = {
  meadow: {
    feels: 'joy', sings: { raga: 'bhupali', sa: 'A' }, seed: 101, scale: ['A', 'B', 'C#', 'E', 'F#'], harmonies: [['A', 'E', 'C#'], ['F#', 'C#', 'A']], paces: [4, 5], players: 1, timbre: 'flute', from: A4, notes: [4, 5], speaks: 40, echo: 0.5, arrivesInBars: 4, choir: 0.7,
    sections: [part(8, 0, 'plain', 0.6, 'end'), part(16, 1, 'answer', 0.5, 'start'), part(16, 1, 'mirror', 0.7, 'end'), part(32, 1, 'plain', 0.5, 'both')],
    levels: { high: 0.8, middle: 0.7, brass: 0.7 },
  },
  butterflies: {
    feels: 'joy', sings: { raga: 'hansadhwani', sa: 'D' }, seed: 111, scale: ['D', 'E', 'F#', 'A', 'B', 'C#'], harmonies: [['D', 'A', 'F#'], ['A', 'E', 'C#']], paces: [5, 6], players: 3, timbre: 'flute', from: E5, notes: [4, 6], speaks: 44, echo: 0.45, arrivesInBars: 4, choir: 0.8,
    sections: [part(16, 1, 'plain', 0.5, 'end'), part(16, 2, 'lift', 0.4, 'start'), part(32, 2, 'answer', 0.5, 'end'), part(32, 3, 'mirror', 0.5, 'both')],
    levels: { high: 0.8, middle: 0.6, brass: 0.6 },
  },
  valley: {
    feels: 'joy', sings: { raga: 'durga', sa: 'D' }, seed: 121, scale: ['A', 'B', 'D', 'E', 'F#', 'G'], harmonies: [['D', 'A', 'F#'], ['E', 'B', 'G']], paces: [5, 4], players: 1, timbre: 'marimba', from: A4, notes: [4, 6], speaks: 44, echo: 0.4, arrivesInBars: 4, choir: 0.4,
    sections: [part(16, 1, 'plain', 0.7, 'end'), part(16, 2, 'answer', 0.8, 'end'), part(32, 2, 'mirror', 0.7, 'end'), part(16, 1, 'lift', 0.9, 'end')],
    levels: { high: 0.85, middle: 0.8, brass: 0.6 },
  },
  dunes: {
    feels: 'solitude', sings: { raga: 'dhani', sa: 'A' }, seed: 202, scale: ['A', 'B', 'C', 'E', 'G'], harmonies: [['A', 'E', 'C'], ['E', 'B', 'G']], paces: [3, 4], players: 1, timbre: 'whistle', from: A4, notes: [3, 4], speaks: 36, echo: 0.6, arrivesInBars: 4, choir: 0.35,
    sections: [part(8, 0, 'plain', 0.7, 'end'), part(8, 1, 'lift', 0.6, 'start'), part(16, 1, 'answer', 0.8, 'end'), part(8, 0, 'mirror', 0.6, 'both')],
    levels: { high: 0.75, middle: 0.85, brass: 0.9 },
  },
  snow: {
    feels: 'peace', sings: { raga: 'bhupali', sa: 'A' }, seed: 303, scale: ['F#', 'G#', 'A', 'C#', 'E'], harmonies: [['F#', 'C#', 'A'], ['A', 'E', 'C#']], paces: [3, 4], players: 1, timbre: 'panpipe', from: A4, notes: [3, 4], speaks: 36, echo: 0.65, arrivesInBars: 4, choir: 0.7,
    sections: [part(8, 0, 'plain', 0.5, 'end'), part(8, 1, 'answer', 0.6, 'end'), part(16, 1, 'lift', 0.4, 'start'), part(16, 0, 'plain', 0.5, 'both')],
    levels: { high: 0.8, middle: 0.6, brass: 0.6 },
  },
  stone: {
    feels: 'longing', sings: { raga: 'megh', sa: 'E' }, seed: 404, scale: ['E', 'F#', 'A', 'B', 'D'], harmonies: [['E', 'B', 'E'], ['D', 'A', 'F#']], paces: [3, 4], players: 1, timbre: 'strings', from: A4, notes: [3, 4], speaks: 36, echo: 0.65, arrivesInBars: 4, choir: 0.5,
    sections: [part(8, 0, 'plain', 0.5, 'end'), part(8, 1, 'mirror', 0.7, 'both'), part(16, 1, 'lift', 0.6, 'end'), part(16, 0, 'answer', 0.8, 'both')],
    levels: { high: 0.8, middle: 0.75, brass: 0.9 },
  },
  water: {
    feels: 'peace', sings: { raga: 'megh', sa: 'F#' }, seed: 505, scale: ['F#', 'G#', 'A', 'B', 'C#', 'E'], harmonies: [['F#', 'C#', 'A'], ['E', 'B', 'G#']], paces: [5, 3], players: 1, timbre: 'harp', from: A4, notes: [4, 6], speaks: 44, echo: 0.55, arrivesInBars: 4, choir: 0.5,
    sections: [part(16, 1, 'plain', 0.5, 'end'), part(16, 2, 'mirror', 0.5, 'start'), part(32, 2, 'lift', 0.6, 'end'), part(8, 0, 'answer', 0.8, 'both')],
    levels: { high: 0.85, middle: 0.9, brass: 0.6 },
  },
  boat: {
    feels: 'courage', sings: { raga: 'darbari', sa: 'F#' }, seed: 515, scale: ['F#', 'G#', 'A', 'B', 'C#', 'D', 'E'], harmonies: [['F#', 'C#', 'A'], ['D', 'A', 'F#']], paces: [6, 5], players: 5, timbre: 'strings', from: A4, notes: [5, 7], speaks: 48, echo: 0.35, arrivesInBars: 3, choir: 0.7,
    sections: [part(16, 0, 'plain', 0.3, 'end'), part(16, 1, 'lift', 0.4, 'end'), part(16, 2, 'plain', 0.3, 'start'), part(16, 1, 'answer', 0.5, 'both')],
    levels: { high: 0.9, middle: 0.7, brass: 1 },
  },
  garden: {
    isLedByDrone: true, feels: 'peace', sings: { raga: 'khamaj', sa: 'A' }, seed: 606, scale: ['A', 'B', 'C#', 'D', 'E', 'F#', 'G'], harmonies: [['A', 'E', 'A'], ['E', 'A', 'E']], paces: [3, 4], players: 1, timbre: 'celesta', from: A4, notes: [4, 6], speaks: 44, echo: 0.4, arrivesInBars: 4, choir: 0.6,
    sections: [part(8, 0, 'plain', 0.4), part(16, 2, 'answer', 0.5, 'end'), part(32, 3, 'lift', 0.4, 'start'), part(16, 2, 'backwards', 0.6, 'end')],
    levels: { high: 0.85, middle: 1, brass: 0.5 },
  },
  sanctuary: {
    feels: 'longing', sings: { raga: 'bhairavi', sa: 'F#' }, seed: 808, scale: ['F#', 'G', 'A', 'B', 'C#', 'D', 'E'], harmonies: [['F#', 'C#', 'A'], ['D', 'A', 'F#']], paces: [3, 4], players: 5, timbre: 'choir', from: A4, notes: [3, 4], speaks: 40, echo: 0.75, arrivesInBars: 4, choir: 1,
    sections: [part(4, 0, 'plain', 0.6, 'end'), part(8, 1, 'mirror', 0.6, 'start'), part(8, 1, 'answer', 0.8, 'end'), part(8, 0, 'plain', 0.6, 'both')],
    levels: { high: 0.8, middle: 0.85, brass: 0.8 },
  },
  tree: {
    feels: 'awe', sings: { raga: 'hansadhwani', sa: 'A' }, seed: 818, scale: ['A', 'B', 'C#', 'E', 'G#'], harmonies: [['A', 'E', 'A'], ['E', 'B', 'G#']], paces: [2, 3], players: 5, timbre: 'choir', from: A4, notes: [3, 4], speaks: 44, echo: 0.9, arrivesInBars: 3, choir: 1,
    sections: [part(4, 0, 'plain', 0.3, 'end'), part(4, 0, 'lift', 0.3, 'end'), part(8, 0, 'plain', 0.5, 'both'), part(8, 0, 'lift', 0.3, 'both')],
    levels: { high: 0.85, middle: 0.6, brass: 1.1 },
  },
  'cave-rain': {
    feels: 'mystery', sings: { raga: 'megh', sa: 'E' }, seed: 909, scale: ['E', 'F#', 'G', 'A', 'B'], harmonies: [['E', 'B', 'G'], ['A', 'E', 'A']], paces: [4, 5], players: 1, timbre: 'marimba', from: A4, notes: [3, 4], speaks: 32, echo: 0.85, arrivesInBars: 3, choir: 0.2,
    sections: [part(16, 1, 'plain', 0.7, 'end'), part(32, 1, 'answer', 0.8, 'end'), part(64, 2, 'backwards', 0.7, 'end'), part(16, 0, 'plain', 0.8, 'end')],
    levels: { high: 0.75, middle: 0.8, brass: 0.8 },
  },
  'cave-lagoon': {
    isLedByDrone: true, feels: 'longing', sings: { raga: 'charukeshi', sa: 'A' }, seed: 919, scale: ['A', 'B', 'C#', 'D', 'E', 'F', 'G'], harmonies: [['A', 'E', 'A'], ['E', 'A', 'E']], paces: [3, 4], players: 3, timbre: 'glass', from: A4, notes: [2, 3], speaks: 32, echo: 0.9, arrivesInBars: 3, choir: 0.5,
    sections: [part(8, 0, 'plain', 0.8, 'end'), part(16, 1, 'answer', 0.9, 'start'), part(8, 0, 'mirror', 0.8, 'end'), part(16, 0, 'lift', 0.9, 'both')],
    levels: { high: 0.7, middle: 1, brass: 0.8 },
  },
  'cave-spores': {
    feels: 'mystery', sings: { raga: 'darbari', sa: 'E' }, seed: 929, scale: ['E', 'F#', 'G', 'A', 'B', 'C', 'D'], harmonies: [['E', 'B', 'G'], ['C', 'G', 'E']], paces: [5, 4], players: 2, timbre: 'spore', from: A4, notes: [4, 7], speaks: 44, echo: 0.8, arrivesInBars: 3, choir: 0.3,
    sections: [part(16, 2, 'plain', 0.6, 'end'), part(64, 3, 'answer', 0.5, 'start'), part(32, 3, 'backwards', 0.7, 'end'), part(64, 4, 'lift', 0.5, 'both')],
    levels: { high: 0.7, middle: 0.8, brass: 0.8 },
  },
  'cave-ember': {
    feels: 'dread', sings: { raga: 'vibhas', sa: 'A' }, seed: 939, scale: ['A', 'Bb', 'C#', 'E', 'F'], harmonies: [['A', 'E', 'A'], ['Bb', 'F', 'Bb']], paces: [2, 3], players: 1, timbre: 'bell', from: A4, notes: [2, 3], speaks: 32, echo: 0.8, arrivesInBars: 2, choir: 0.4,
    sections: [part(8, 0, 'plain', 0.8, 'end'), part(8, 0, 'mirror', 0.9, 'end'), part(16, 1, 'plain', 0.8, 'end'), part(8, 0, 'answer', 0.9, 'both')],
    levels: { high: 0.65, middle: 0.95, brass: 1 },
  },
  'cave-frost': {
    feels: 'wonder', sings: { raga: 'bhupali', sa: 'E' }, seed: 949, scale: ['F#', 'G#', 'B', 'C#', 'E', 'A'], harmonies: [['E', 'B', 'G#'], ['F#', 'C#', 'A']], paces: [3, 5], players: 3, timbre: 'crystal', from: E5, notes: [3, 4], speaks: 36, echo: 0.95, arrivesInBars: 3, choir: 0.6,
    sections: [part(8, 0, 'plain', 0.5, 'end'), part(32, 1, 'lift', 0.5, 'start'), part(16, 1, 'mirror', 0.6, 'end'), part(64, 2, 'plain', 0.5, 'both')],
    levels: { high: 0.7, middle: 0.7, brass: 0.8 },
  },
  sky: {
    feels: 'courage', sings: { raga: 'hansadhwani', sa: 'D' }, seed: 1111, scale: ['D', 'E', 'F#', 'A', 'B', 'C#'], harmonies: [['D', 'A', 'F#'], ['A', 'E', 'C#']], paces: [6, 5], players: 5, timbre: 'strings', from: A4, notes: [4, 6], speaks: 48, echo: 0.45, arrivesInBars: 3, choir: 0.7,
    sections: [part(16, 0, 'plain', 0.6, 'end'), part(16, 1, 'lift', 0.5, 'start'), part(16, 2, 'answer', 0.6, 'end'), part(16, 1, 'lift', 0.8, 'both')],
    levels: { high: 0.95, middle: 0.8, brass: 1 },
  },
  gathering: {
    feels: 'longing', sings: { raga: 'durga', sa: 'E' }, seed: 1121, scale: ['E', 'F#', 'G#', 'A', 'B', 'C#'], harmonies: [['E', 'B', 'G#'], ['A', 'E', 'C#']], paces: [4, 5], players: 3, timbre: 'strings', from: A4, notes: [3, 5], speaks: 40, echo: 0.5, arrivesInBars: 4, choir: 0.5,
    sections: [part(8, 0, 'plain', 0.6, 'end'), part(16, 1, 'answer', 0.6, 'start'), part(16, 1, 'lift', 0.7, 'end'), part(16, 1, 'mirror', 0.6, 'both')],
    levels: { high: 0.85, middle: 0.75, brass: 0.9 },
  },
  ships: {
    feels: 'wonder', sings: { raga: 'dhani', sa: 'F#' }, seed: 1131, scale: ['A', 'B', 'C#', 'E', 'F#', 'G#'], harmonies: [['F#', 'C#', 'A'], ['E', 'B', 'G#']], paces: [6, 5], players: 3, timbre: 'guitar', from: A4, notes: [4, 5], speaks: 44, echo: 0.6, arrivesInBars: 3, choir: 0.5,
    sections: [part(16, 0, 'plain', 0.5, 'end'), part(16, 1, 'lift', 0.5, 'end'), part(32, 2, 'answer', 0.6, 'start'), part(16, 1, 'lift', 0.5, 'both')],
    levels: { high: 0.85, middle: 0.7, brass: 0.9 },
  },
  formation: {
    feels: 'courage', sings: { raga: 'hansadhwani', sa: 'A' }, seed: 1141, scale: ['A', 'B', 'C#', 'E', 'F#', 'G#'], harmonies: [['A', 'E', 'C#'], ['F#', 'C#', 'A']], paces: [8, 6], players: 5, timbre: 'guitar', from: A4, notes: [5, 6], speaks: 48, echo: 0.45, arrivesInBars: 3, choir: 0.6,
    sections: [part(16, 1, 'plain', 0.3, 'end'), part(16, 2, 'plain', 0.3, 'end'), part(32, 2, 'lift', 0.4, 'end'), part(32, 3, 'answer', 0.3, 'both')],
    levels: { high: 0.9, middle: 0.6, brass: 1 },
  },
  medusas: {
    feels: 'wonder', sings: { raga: 'yaman', sa: 'D' }, seed: 1212, scale: ['D', 'E', 'F#', 'G#', 'A', 'C#'], harmonies: [['D', 'A', 'F#'], ['C#', 'G#', 'E']], paces: [3, 5], players: 3, timbre: 'glass', from: E5, notes: [3, 4], speaks: 36, echo: 0.8, arrivesInBars: 4, choir: 0.7,
    sections: [part(8, 0, 'plain', 0.7, 'end'), part(64, 2, 'plain', 0.9, 'both'), part(16, 1, 'backwards', 0.7, 'start'), part(64, 3, 'lift', 0.9, 'both')],
    levels: { high: 0.75, middle: 0.9, brass: 0.6 },
  },
  sun: {
    feels: 'longing', sings: { raga: 'malkauns', sa: 'C#' }, seed: 1222, scale: ['C#', 'E', 'F#', 'G#', 'A', 'B'], harmonies: [['C#', 'G#', 'E'], ['A', 'E', 'C#']], paces: [2, 3], players: 5, timbre: 'strings', from: A4, notes: [3, 4], speaks: 44, echo: 0.8, arrivesInBars: 3, choir: 1,
    sections: [part(4, 0, 'plain', 0.6, 'end'), part(8, 0, 'answer', 0.6, 'both'), part(8, 1, 'lift', 0.5, 'end'), part(8, 0, 'mirror', 0.6, 'both')],
    levels: { high: 0.85, middle: 0.8, brass: 1 },
  },
  sunrise: {
    feels: 'awe', sings: { raga: 'bhairav', sa: 'A' }, seed: 1232, scale: ['A', 'Bb', 'C#', 'D', 'E', 'F', 'G#'], harmonies: [['A', 'E', 'C#'], ['D', 'A', 'F']], paces: [3, 2], players: 5, timbre: 'choir', from: A4, notes: [3, 5], speaks: 44, echo: 1, arrivesInBars: 2, choir: 1,
    sections: [part(4, 0, 'plain', 0, 'end'), part(8, 0, 'lift', 0, 'end'), part(8, 1, 'lift', 0, 'both'), part(16, 1, 'lift', 0, 'both')],
    levels: { high: 1, middle: 0.8, brass: 1.2 },
  },
  wendigo: {
    feels: 'dread', sings: { raga: 'vibhas', sa: 'A' }, seed: 1313, scale: ['A', 'Bb', 'C#', 'E', 'F'], harmonies: [['A', 'E', 'A'], ['Bb', 'F', 'Bb']], paces: [2, 3], players: 5, timbre: 'hushed', from: A4, notes: [2, 3], speaks: 40, echo: 0.6, arrivesInBars: 2, choir: 0.3,
    sections: [part(4, 0, 'plain', 0.5, 'end'), part(4, 0, 'backwards', 0.8, 'end'), part(8, 0, 'plain', 0.6, 'both'), part(4, 0, 'answer', 0.9, 'both')],
    levels: { high: 0.4, middle: 0.5, brass: 0.6 },
  },
  'white-room': {
    feels: 'solitude', sings: null, seed: 1414, scale: ['A', 'B', 'E', 'F#'], harmonies: [['A', 'E', 'B'], ['E', 'B', 'E']], paces: [2, 3], players: 1, timbre: 'glass', from: E5, notes: [2, 2], speaks: 24, echo: 0.6, arrivesInBars: 2, choir: 0,
    sections: [part(4, 0, 'plain', 0), part(4, 0, 'answer', 0.2, 'end'), part(8, 0, 'plain', 0), part(4, 0, 'backwards', 0.3, 'end')],
    levels: { high: 0.4, middle: 0.4, brass: 0.3 },
  },
  laboratory: {
    feels: 'peace', sings: { raga: 'bhupali', sa: 'A' }, seed: 1515, scale: ['A', 'B', 'C#', 'E', 'F#', 'G#'], harmonies: [['A', 'E', 'C#'], ['F#', 'C#', 'A']], paces: [3, 4], players: 3, timbre: 'guitar', from: A4, notes: [2, 4], speaks: 40, echo: 0.7, arrivesInBars: 3, choir: 0.8,
    sections: [part(8, 0, 'plain', 0.4, 'end'), part(8, 0, 'answer', 0.4, 'end'), part(16, 1, 'plain', 0.5, 'end'), part(8, 0, 'mirror', 0.4, 'end')],
    levels: { high: 0.6, middle: 0.6, brass: 0.4 },
  },
} as const satisfies Record<string, LandSong>;

const GIANT_SONG = {
  scale: ['D', 'E', 'F#', 'G#', 'A', 'B', 'C#'], harmonies: [['D', 'A', 'F#'], ['F#', 'C#', 'A']], paces: [4, 5], from: A4, speaks: 40, echo: 0.4, arrivesInBars: 2,
  machine: {
    kicks: [[0], [0, 40], [0, 24, 40], [0, 12, 40, 56]], snares: [[], [32], [32], [32]], hats: [[], EIGHTHS, TRAP_HATS, ROLLING_HATS], bass: [[0], [0, 40], [0, 24, 40], [0, 40]],
    arpeggio: [null, null, null, null], caress: 1, ducks: 0, louder: 1.15,
  },
} as const;
const GIANT_MEETS = { ...GIANT_SONG, machine: { ...GIANT_SONG.machine, kicks: [[0], [0], [0, 40], [0, 40]], snares: [[], [], [32], [32]], hats: [[], [], EIGHTHS, TRAP_HATS], louder: 1 } } as const;

const GIANT = {
  giant: {
    ...GIANT_SONG, feels: 'courage', sings: { raga: 'yaman', sa: 'D' }, seed: 1616, players: 5, timbre: 'strings', notes: [3, 4], choir: 0.9,
    sections: [part(8, 0, 'plain', 0.4, 'end'), part(8, 0, 'lift', 0.4, 'end'), part(16, 1, 'answer', 0.4, 'both'), part(16, 1, 'lift', 0.3, 'both')], levels: { high: 0.9, middle: 0.6, brass: 1.1 },
  },
  'giant-butterflies': {
    ...GIANT_MEETS, feels: 'joy', sings: { raga: 'hansadhwani', sa: 'D' }, seed: 1626, players: 3, timbre: 'flute', notes: [4, 5], choir: 1,
    sections: [part(16, 1, 'plain', 0.4, 'end'), part(16, 2, 'lift', 0.4, 'start'), part(32, 2, 'answer', 0.4, 'end'), part(16, 1, 'lift', 0.4, 'both')], levels: { high: 0.9, middle: 0.6, brass: 0.9 },
  },
  'giant-medusas': {
    ...GIANT_MEETS, feels: 'wonder', sings: { raga: 'yaman', sa: 'D' }, seed: 1636, players: 3, timbre: 'glass', notes: [3, 4], choir: 1, echo: 0.8,
    sections: [part(8, 0, 'plain', 0.7, 'end'), part(16, 1, 'mirror', 0.7, 'end'), part(8, 0, 'answer', 0.7, 'both'), part(32, 2, 'lift', 0.6, 'both')], levels: { high: 0.85, middle: 0.8, brass: 0.9 },
  },
  'giant-flock': {
    ...GIANT_MEETS, feels: 'courage', sings: { raga: 'yaman', sa: 'D' }, seed: 1646, players: 5, timbre: 'guitar', notes: [4, 5], choir: 0.9,
    sections: [part(16, 0, 'plain', 0.4, 'end'), part(16, 1, 'lift', 0.4, 'end'), part(16, 2, 'answer', 0.4, 'start'), part(32, 2, 'lift', 0.4, 'both')], levels: { high: 0.9, middle: 0.6, brass: 1 },
  },
} as const satisfies Record<string, MachineSong>;

const SHIP = {
  'ship-parked': {
    feels: 'peace', sings: { raga: 'bhupali', sa: 'A' }, seed: 2101, scale: ['A', 'B', 'C#', 'E', 'F#'], harmonies: [['A', 'E', 'A'], ['F#', 'C#', 'F#']], paces: [4, 5], players: 1, timbre: 'synth', from: A4, notes: [2, 3], speaks: 32, echo: 0.2, arrivesInBars: 2, choir: 0,
    sections: [part(8, 0, 'plain', 0.3, 'end'), part(16, 1, 'answer', 0.4, 'start'), part(16, 0, 'plain', 0.3, 'end'), part(32, 1, 'mirror', 0.4, 'both')], levels: { high: 0.5, middle: 0.4, brass: 0.45 },
    machine: { kicks: NONE, snares: NONE, hats: NONE, bass: [[0], [0], [0, 32], [0]], arpeggio: [null, null, null, null], caress: 1, ducks: 0, louder: 1 },
  },
  'ship-takeoff': {
    feels: 'drive', sings: { raga: 'kafi', sa: 'E' }, seed: 2202, scale: ['E', 'F#', 'G', 'A', 'B', 'C#', 'D'], harmonies: [['E', 'B', 'G'], ['A', 'E', 'C#']], paces: [6, 8], players: 1, timbre: 'synth', from: A4, notes: [4, 5], speaks: 48, echo: 0.15, arrivesInBars: 1, choir: 1, isUrgent: true,
    sections: [part(8, 0, 'plain', 0), part(16, 0, 'lift', 0), part(16, 1, 'lift', 0.2, 'end'), part(16, 2, 'lift', 0.2, 'end')], levels: { high: 0.75, middle: 0.4, brass: 1.2 },
    machine: { kicks: [[0], [0, 32], BEATS, BEATS], snares: NONE, hats: NONE, bass: [[0], [0, 32], EIGHTHS, EIGHTHS], arpeggio: [8, 8, 16, 16], caress: 4, ducks: 0, louder: 1.9 },
  },
  'ship-planet': {
    feels: 'courage', sings: { raga: 'bhimpalasi', sa: 'E' }, seed: 2303, scale: ['E', 'F#', 'G', 'A', 'B', 'C#', 'D'], harmonies: [['E', 'B', 'G'], ['A', 'E', 'C#']], paces: [6, 5], players: 1, timbre: 'synth', from: A4, notes: [4, 5], speaks: 44, echo: 0.18, arrivesInBars: 4, choir: 0.4,
    sections: [part(16, 1, 'plain', 0.5, 'end'), part(16, 2, 'answer', 0.5, 'start'), part(16, 0, 'mirror', 0.7, 'end'), part(32, 2, 'lift', 0.5, 'both')], levels: { high: 0.75, middle: 0.7, brass: 0.8 },
    machine: { kicks: [[0, 32], [0, 32], [0], [0, 32, 56]], snares: NONE, hats: NONE, bass: [[0, 24, 40], [0, 24, 40], [0], [0, 24, 40, 56]], arpeggio: [null, null, null, 8], caress: 2, ducks: 0, louder: 1.5 },
  },
  'ship-space': {
    feels: 'wonder', sings: { raga: 'bageshree', sa: 'E' }, seed: 2404, scale: ['E', 'F#', 'G', 'A', 'B', 'C#', 'D'], harmonies: [['E', 'B', 'G'], ['A', 'E', 'C#']], paces: [3, 4], players: 3, timbre: 'synth', from: E5, notes: [3, 4], speaks: 40, echo: 0.3, arrivesInBars: 3, choir: 0.4,
    sections: [part(8, 0, 'plain', 0.8, 'end'), part(16, 1, 'answer', 0.7, 'start'), part(16, 0, 'lift', 0.8, 'end'), part(32, 2, 'plain', 0.6, 'both')], levels: { high: 0.65, middle: 0.85, brass: 0.8 },
    machine: { kicks: [[], [0], [0], [0, 40]], snares: NONE, hats: [BEATS, BEATS, BEATS, BEATS], bass: [[0], [0], [0, 32], [0, 32]], arpeggio: [null, null, 8, 16], caress: 1, ducks: 0, louder: 1.5 },
  },
  'ship-adrift': {
    feels: 'solitude', sings: { raga: 'dhani', sa: 'E' }, seed: 2454, scale: ['E', 'F#', 'G', 'A', 'B', 'D'], harmonies: [['E', 'B', 'G'], ['D', 'A', 'F#']], paces: [2, 3], players: 5, timbre: 'hushed', from: A4, notes: [2, 3], speaks: 36, echo: 0.9, arrivesInBars: 2, choir: 0.6,
    sections: [part(4, 0, 'plain', 0.8, 'end'), part(4, 0, 'answer', 0.9, 'end'), part(8, 0, 'backwards', 0.8, 'end'), part(4, 0, 'plain', 0.9, 'both')], levels: { high: 0.8, middle: 1, brass: 0.7 },
    machine: { kicks: NONE, snares: NONE, hats: NONE, bass: [[], [0], [], [0]], arpeggio: [null, null, null, null], caress: 1, ducks: 0, louder: 1.2 },
  },
  'ship-hyperdrive': {
    feels: 'drive', sings: { raga: 'kafi', sa: 'E' }, seed: 2505, scale: ['E', 'F#', 'G', 'A', 'B', 'C#', 'D'], harmonies: [['E', 'B', 'G'], ['A', 'E', 'C#']], paces: [8, 6], players: 3, timbre: 'synth', from: A4, notes: [5, 6], speaks: 56, echo: 0.08, arrivesInBars: 1, choir: 1, isUrgent: true,
    sections: [part(16, 0, 'plain', 0), part(16, 0, 'lift', 0), part(32, 0, 'answer', 0.2, 'end'), part(32, 0, 'lift', 0, 'end')], levels: { high: 0.95, middle: 0.4, brass: 1.3 },
    machine: { kicks: [BEATS, BEATS, BEATS, [0, 16, 32, 48, 56]], snares: [[], [16, 48], [16, 48], [16, 48]], hats: [[], [], EIGHTHS, EIGHTHS], bass: [EIGHTHS, EIGHTHS, EIGHTHS, EIGHTHS], arpeggio: [16, 16, 32, 32], caress: 4, ducks: 0.85, louder: 2.1 },
  },
  'ship-landing': {
    feels: 'peace', sings: { raga: 'bhupali', sa: 'A' }, seed: 2606, scale: ['A', 'B', 'C#', 'E', 'F#'], harmonies: [['A', 'E', 'C#'], ['F#', 'C#', 'A']], paces: [3, 4], players: 1, timbre: 'synth', from: A4, notes: [3, 4], speaks: 36, echo: 0.3, arrivesInBars: 2, choir: 0.6,
    sections: [part(8, 0, 'plain', 0.6, 'end'), part(8, 0, 'answer', 0.6, 'end'), part(16, 1, 'plain', 0.6, 'end'), part(8, 0, 'answer', 0.6, 'both')], levels: { high: 0.7, middle: 0.8, brass: 0.6 },
    machine: { kicks: NONE, snares: NONE, hats: NONE, bass: [[0], [0], [0], [0]], arpeggio: [null, null, null, null], caress: 1, ducks: 0, louder: 1.4 },
  },
} as const satisfies Record<string, MachineSong>;

export type LandSongName = keyof typeof LAND;
export type GiantSongName = keyof typeof GIANT;
export type ShipSongName = keyof typeof SHIP;
export type SongName = LandSongName | GiantSongName | ShipSongName;

export const SONGS: Readonly<Record<SongName, Song>> = { ...LAND, ...GIANT, ...SHIP };
export const LAND_SONGS = Object.keys(LAND) as readonly LandSongName[];
export const GIANT_SONGS = Object.keys(GIANT) as readonly GiantSongName[];
export const SHIP_SONGS = Object.keys(SHIP) as readonly ShipSongName[];
export const SONG_NAMES: readonly SongName[] = [...LAND_SONGS, ...GIANT_SONGS, ...SHIP_SONGS];
