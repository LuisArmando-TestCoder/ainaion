/** @central What a song is, for whoever writes one: the engine plays any table of songs and holds none of its own. `feels` is its emotion, and emotions.ts says what that does to it. `sings` is the raga of its singer and the note he calls Sa. `scale` holds the notes a song may use, `harmonies` the two chords it swings between, `paces` its tempo and the one it takes when the song before it has the same. A `MachineSong` brings drums and a bass of its own. This game's songs stand in src/game/songs.ts. */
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
