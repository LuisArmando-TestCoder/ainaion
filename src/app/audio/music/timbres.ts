/** @central What each instrument of the music is made of. An overtone is a multiple of the note, its share of the loudness and how long it rings. Strings, pipes and voices have whole overtones; bells, crystal and spores have uneven ones. `attack` is how long a note takes to arrive and `holds` how long a bow or a breath keeps it up before it fades. No note on land arrives faster than a plucked string. */
import type { Timbre } from '../../../engine/music/index.ts';

export type Overtone = readonly [ratio: number, share: number, rings: number];

export interface Instrument {
  readonly overtones: readonly Overtone[];
  readonly attack: number;
  readonly holds?: number;
  readonly level: number;
  readonly wave: OscillatorType;
}

export const INSTRUMENTS: Readonly<Record<Timbre, Instrument>> = {
  harp: { overtones: [[1, 1, 2.2], [2, 0.38, 1.3], [3, 0.16, 0.7], [4, 0.07, 0.4]], attack: 0.006, level: 1, wave: 'sine' },
  glass: { overtones: [[1, 1, 3.4], [2, 0.12, 2.4], [2.92, 0.1, 1.2]], attack: 0.03, level: 0.85, wave: 'sine' },
  crystal: { overtones: [[1, 1, 3.6], [2.76, 0.2, 1.6], [5.4, 0.08, 0.6], [1.006, 0.5, 3.6]], attack: 0.012, level: 0.6, wave: 'sine' },
  bell: { overtones: [[1, 1, 3.2], [2, 0.3, 2], [2.4, 0.14, 1.3], [4.1, 0.08, 0.6]], attack: 0.006, level: 0.8, wave: 'sine' },
  flute: { overtones: [[1, 1, 1.4], [2, 0.3, 1.1], [3, 0.08, 0.7]], attack: 0.09, holds: 0.3, level: 0.9, wave: 'sine' },
  panpipe: { overtones: [[1, 1, 1.3], [3, 0.2, 0.8], [5, 0.05, 0.4]], attack: 0.06, holds: 0.35, level: 0.95, wave: 'sine' },
  whistle: { overtones: [[1, 1, 1.2], [2, 0.05, 0.8]], attack: 0.07, holds: 0.5, level: 0.95, wave: 'sine' },
  celesta: { overtones: [[1, 1, 1.8], [3, 0.14, 0.8], [4, 0.2, 0.7]], attack: 0.006, level: 0.9, wave: 'sine' },
  marimba: { overtones: [[1, 1, 0.9], [3.93, 0.22, 0.22], [9.2, 0.05, 0.08]], attack: 0.006, level: 1.1, wave: 'sine' },
  guitar: { overtones: [[1, 1, 1.9], [2, 0.6, 1.2], [3, 0.34, 0.8], [4, 0.2, 0.5], [5, 0.12, 0.35]], attack: 0.006, level: 0.75, wave: 'sine' },
  strings: { overtones: [[1, 1, 1.5], [2, 0.5, 1.4], [3, 0.33, 1.2], [4, 0.2, 1], [5, 0.12, 0.8]], attack: 0.16, holds: 0.5, level: 0.6, wave: 'sine' },
  hushed: { overtones: [[1, 1, 2.4], [2, 0.3, 2.2], [3, 0.12, 1.6]], attack: 0.5, holds: 0.6, level: 0.65, wave: 'sine' },
  spore: { overtones: [[1, 1, 0.5], [1.41, 0.3, 0.35], [2.02, 0.2, 0.25]], attack: 0.015, level: 1, wave: 'sine' },
  choir: { overtones: [[1, 1, 2.6], [1.003, 0.7, 2.6], [2, 0.28, 2], [3, 0.1, 1.4]], attack: 0.45, holds: 0.8, level: 0.6, wave: 'sine' },
  synth: { overtones: [[1, 0.6, 0.62], [1.004, 0.5, 0.62], [2, 0.12, 0.3]], attack: 0.004, level: 1.7, wave: 'triangle' },
};
