/** @central What each instrument of the music is made of. An instrument is a blend of layers: `keys` is a struck electric piano, one tone shaking another so that a harder note is richer; `analog` is a pair of oscillators a little apart that move from one shape to the next while the note lives; `grains` is a texture of tiny pieces of sound. A layer may sound an octave lower, which gives a high melody a body. All of them go through one filter that opens with the strength of the note: `rests` is how far it is open for a soft note, `opens` how much further for a strong one, in multiples of the note, and `closes` how many seconds it takes to sink back. `attack` is how long a note takes to arrive, `holds` how long a bow or a breath keeps it up and `rings` how long it fades. No note on land arrives faster than a plucked string. */
import type { Timbre } from '../../../engine/music/index.ts';
import type { Texture } from './grains.ts';
import type { Shape } from './shapes.ts';

interface AnyLayer {
  readonly share: number;
  readonly octave: number;
  readonly rings?: number;
}

export interface Keys extends AnyLayer {
  readonly kind: 'keys';
  readonly ratio: number;
  readonly shakes: number;
  readonly dulls: number;
}

export interface Analog extends AnyLayer {
  readonly kind: 'analog';
  readonly from: Shape;
  readonly to: Shape;
  readonly apartCents: number;
}

export interface Grainy extends AnyLayer {
  readonly kind: 'grains';
  readonly texture: Texture;
}

export type Layer = Keys | Analog | Grainy;

export interface Instrument {
  readonly layers: readonly Layer[];
  readonly filter: { readonly rests: number; readonly opens: number; readonly closes: number };
  readonly attack: number;
  readonly holds?: number;
  readonly rings: number;
  readonly level: number;
}

const keys = (share: number, octave: number, ratio: number, shakes: number, dulls: number, rings = 1): Keys => ({ kind: 'keys', share, octave, ratio, shakes, dulls, rings });
const analog = (share: number, octave: number, from: Shape, to: Shape, apartCents: number, rings = 1): Analog => ({ kind: 'analog', share, octave, from, to, apartCents, rings });
const grains = (share: number, octave: number, texture: Texture, rings = 1): Grainy => ({ kind: 'grains', share, octave, texture, rings });

export const INSTRUMENTS: Readonly<Record<Timbre, Instrument>> = {
  harp: { layers: [keys(0.7, 0, 1, 1.1, 0.35), analog(0.7, -1, 'hollow', 'round', 4, 0.8), grains(0.12, 0, 'bow', 0.7)], filter: { rests: 2, opens: 3, closes: 0.5 }, attack: 0.006, rings: 2.2, level: 1 },
  glass: { layers: [keys(0.5, 0, 2, 0.5, 1.4), analog(0.6, -1, 'round', 'hollow', 6), grains(0.3, -1, 'air')], filter: { rests: 1.8, opens: 2, closes: 1.6 }, attack: 0.05, rings: 3.2, level: 0.9 },
  crystal: { layers: [keys(0.45, 0, 3.5, 0.35, 0.7, 0.7), analog(0.7, -1, 'round', 'hollow', 5), grains(0.25, 0, 'dust')], filter: { rests: 2, opens: 2.4, closes: 1.2 }, attack: 0.02, rings: 3, level: 0.85 },
  bell: { layers: [keys(0.6, 0, 3.5, 0.5, 0.5), keys(0.6, -1, 1, 0.5, 0.8), grains(0.12, -1, 'air')], filter: { rests: 2.2, opens: 2.4, closes: 0.9 }, attack: 0.008, rings: 2.8, level: 0.9 },
  flute: { layers: [analog(0.5, 0, 'hollow', 'round', 5), analog(0.4, -1, 'hollow', 'hollow', 7), grains(0.55, 0, 'air')], filter: { rests: 1.6, opens: 1.8, closes: 0.8 }, attack: 0.08, holds: 0.3, rings: 1.4, level: 0.9 },
  panpipe: { layers: [analog(0.45, 0, 'reed', 'hollow', 4), keys(0.35, -1, 1, 0.8, 0.2, 0.8), grains(0.7, 0, 'air')], filter: { rests: 1.5, opens: 2, closes: 0.5 }, attack: 0.05, holds: 0.3, rings: 1.3, level: 0.9 },
  whistle: { layers: [analog(0.6, 0, 'reed', 'hollow', 8), analog(0.5, -1, 'reed', 'reed', 6), grains(0.35, 0, 'air')], filter: { rests: 1.6, opens: 2.4, closes: 0.6 }, attack: 0.05, holds: 0.4, rings: 1.3, level: 0.85 },
  celesta: { layers: [keys(0.55, 0, 4, 0.45, 0.25, 0.8), keys(0.7, -1, 1, 0.7, 0.4)], filter: { rests: 2.2, opens: 3, closes: 0.6 }, attack: 0.006, rings: 1.9, level: 1 },
  marimba: { layers: [keys(0.7, 0, 4, 0.7, 0.06, 0.5), keys(0.8, -1, 1, 0.6, 0.12)], filter: { rests: 2, opens: 3, closes: 0.2 }, attack: 0.006, rings: 1.1, level: 1.1 },
  guitar: { layers: [analog(0.55, 0, 'bright', 'hollow', 6), analog(0.6, -1, 'bright', 'round', 5), keys(0.3, 0, 1, 1.4, 0.15, 0.5)], filter: { rests: 1.4, opens: 4, closes: 0.28 }, attack: 0.006, rings: 1.9, level: 0.85 },
  strings: { layers: [analog(0.5, 0, 'bright', 'reed', 9), analog(0.45, -1, 'bright', 'bright', 11), grains(0.4, -1, 'bow')], filter: { rests: 1.4, opens: 2.2, closes: 1.1 }, attack: 0.16, holds: 0.5, rings: 1.6, level: 0.8 },
  hushed: { layers: [analog(0.5, -1, 'reed', 'hollow', 12), analog(0.4, 0, 'round', 'reed', 7), grains(0.45, -1, 'bow')], filter: { rests: 1.2, opens: 1.2, closes: 2 }, attack: 0.5, holds: 0.6, rings: 2.4, level: 0.8 },
  spore: { layers: [keys(0.6, 0, 1.41, 0.9, 0.12), analog(0.5, -1, 'hollow', 'round', 14), grains(0.6, 0, 'dust')], filter: { rests: 1.6, opens: 3, closes: 0.15 }, attack: 0.015, rings: 0.7, level: 1 },
  choir: { layers: [grains(0.8, -1, 'voices'), grains(0.45, 0, 'voices'), analog(0.35, -1, 'reed', 'hollow', 13)], filter: { rests: 1.6, opens: 1.6, closes: 1.4 }, attack: 0.4, holds: 0.8, rings: 2.6, level: 0.8 },
  synth: { layers: [analog(0.6, 0, 'bright', 'hollow', 10), analog(0.5, -1, 'bright', 'bright', 7), keys(0.2, 0, 1, 1.6, 0.08, 0.4)], filter: { rests: 1.3, opens: 5, closes: 0.16 }, attack: 0.004, rings: 0.75, level: 1.2 },
};
