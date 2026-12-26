/** @central The two quiet French pieces, played by the world's own instruments. The tops are bells heard mostly through their reverb. Every part has its own instruments, loudness and echo, and every bar its own strength, so a phrase breathes. Under Satie's basses a soft two-toned voice hums, which is not his; nothing is added to Debussy, whose steps walk alone. */
import { playBlend } from '../src/app/audio/music/blend.ts';
import { INSTRUMENTS, type Instrument } from '../src/app/audio/music/timbres.ts';
import { handsOf } from '../src/app/audio/music/vibrato.ts';
import { playPad } from '../src/app/audio/music/voices.ts';
import { smoothstep } from '../src/engine/math/index.ts';
import { evenPitch, hertzOf, RESTED_MOOD, sounding } from '../src/engine/music/index.ts';
import { midiOf } from './cathedral-score.ts';
import { type Lift, playThroats } from './overtone-voice.ts';
import { type QuietNote, type QuietRole, SATIE, SNOW } from './quiet-scores.ts';
import { type Cue, perform, type Stage } from './stage.ts';

interface Part {
  readonly timbres: readonly (readonly [instrument: Instrument, share: number, players: number])[];
  readonly level: number;
  readonly echo: number;
  readonly padded?: number;
  readonly dry?: number;
  readonly isStruck?: boolean;
}

interface Piece {
  readonly seed: number;
  readonly notes: readonly QuietNote[];
  readonly beats: number;
  readonly beatSeconds: number;
  readonly ringsSeconds: number;
  readonly parts: Readonly<Partial<Record<QuietRole, Part>>>;
  readonly strengthAt: (place: number) => number;
  readonly under: readonly Undertone[];
}

interface Undertone {
  readonly bar: number;
  readonly bars: number;
  readonly name: string;
  readonly overtones: readonly number[];
}

const LOWEST = midiOf('A1');
const STARTS_SECONDS = 0.5;
const LATEST_HAND = 0.018;
const [HUM_LEVEL, HUM_ECHO, HUM_CHEST, HUM_OVERLAPS] = [0.5, 0.4, 0.8, 1.6];
const pitchOf = (midi: number): number => evenPitch(midi - LOWEST);
const breathing = (place: number, phrase: number): number => 0.5 - 0.5 * Math.cos((2 * Math.PI * place) / phrase);

const { harp, hushed, glass, bell } = INSTRUMENTS;
const HIGH_BELL: Instrument = { ...bell, layers: bell.layers.map((layer) => (layer.octave < 0 ? { ...layer, share: layer.share * 0.3 } : layer)) };
const TOPS: Pick<Part, 'timbres' | 'echo' | 'dry' | 'isStruck'> = { timbres: [[HIGH_BELL, 1, 1]], echo: 0.5, dry: 0.15, isStruck: true };

const PIECES = {
  gymnopedie: {
    seed: 1888, notes: SATIE, beats: 3, beatSeconds: 0.86, ringsSeconds: 7,
    parts: {
      ground: { timbres: [[harp, 0.6, 1]], level: 0.62, echo: 0, padded: 0.8 },
      chords: { timbres: [[hushed, 0.5, 1], [harp, 0.35, 1]], level: 0.8, echo: 0.35 },
      tune: { ...TOPS, level: 6 },
    },
    strengthAt: (place) => 0.45 + 0.2 * breathing(place - 4, 8) + 0.2 * smoothstep(20, 32, place) * (1 - smoothstep(35, 39, place)),
    under: [
      { bar: 13, bars: 4, name: 'D2', overtones: [6, 8, 9, 8] },
      { bar: 23, bars: 4, name: 'D2', overtones: [8, 9, 8, 6] },
      { bar: 27, bars: 5, name: 'D2', overtones: [9, 12, 9, 8, 6] },
      { bar: 35, bars: 2, name: 'E2', overtones: [8, 9] },
      { bar: 38, bars: 2, name: 'D2', overtones: [9, 8] },
    ],
  },
  footsteps: {
    seed: 1910, notes: SNOW, beats: 4, beatSeconds: 1.36, ringsSeconds: 8,
    parts: {
      ground: { timbres: [[hushed, 0.7, 1], [harp, 0.5, 1]], level: 1, echo: 0, padded: 1.2 },
      chords: { timbres: [[hushed, 0.6, 1]], level: 0.9, echo: 0.4 },
      steps: { timbres: [[glass, 0.55, 1]], level: 0.6, echo: 0.6 },
      light: { ...TOPS, level: 1.6 },
      tune: { ...TOPS, level: 4.5 },
    },
    strengthAt: (place) => 0.45 + 0.15 * breathing(place, 4) + 0.22 * smoothstep(9, 13, place) * (1 - smoothstep(13.5, 16, place)),
    under: [],
  },
} as const satisfies Record<string, Piece>;

export type QuietPiece = keyof typeof PIECES;

function hums({ context, workshop, place }: Stage, { beats, beatSeconds, under }: Piece): readonly Cue[] {
  const throat = place(HUM_LEVEL, HUM_ECHO);
  const barSeconds = beats * beatSeconds;
  return under.map(({ bar, bars, name, overtones }) => {
    const at = STARTS_SECONDS + (bar - 1) * barSeconds;
    const lifts: readonly Lift[] = overtones.map((overtone, index) => ({ at: (index * bars * barSeconds) / overtones.length, overtone }));
    return { at, play: () => playThroats(context, throat, workshop, { at, seconds: bars * barSeconds + HUM_OVERLAPS, hertz: hertzOf(pitchOf(midiOf(name))), strength: 1, chest: HUM_CHEST, lifts }) };
  });
}

function played(stage: Stage, piece: Piece): readonly Cue[] {
  const { context, workshop, random, place } = stage;
  const { notes, beats, beatSeconds, parts, strengthAt } = piece;
  const bars = [...new Set(notes.map(({ bar }) => bar))].sort((one, other) => one - other);
  const buses = Object.fromEntries(Object.entries(parts).map(([role, { level, echo, dry }]) => [role, place(level, echo, dry)])) as Partial<Record<QuietRole, AudioNode>>;
  return notes.map(({ bar, role, beat, lasts, midis }) => {
    const { timbres, padded = 0, isStruck = false } = parts[role]!;
    const into = buses[role]!;
    const seconds = lasts * beatSeconds;
    const from = bars.indexOf(bar) + beat / beats;
    const at = STARTS_SECONDS + from * beats * beatSeconds;
    const strength = strengthAt(from);
    const pitches = midis.map(pitchOf);
    return {
      at,
      play: () => {
        const chord = sounding(pitches);
        if (padded > 0 && chord) playPad(context, into, workshop, 'shadow', { at, seconds: seconds * 1.4, pitches: chord, strength: strength * padded, mood: RESTED_MOOD });
        pitches.forEach((pitch, index) => timbres.forEach(([instrument, share, players]) => {
          const holds = isStruck ? 0 : Math.max(0.05, seconds * 0.8 - instrument.attack);
          const aside = pitches.length === 1 ? 0 : (index / (pitches.length - 1)) * 0.8 - 0.4;
          playBlend(context, into, workshop, { ...instrument, holds }, { at: at + random() * LATEST_HAND, seconds, pitches: [pitch], strength: (strength * share * 1.6) / Math.sqrt(pitches.length), mood: RESTED_MOOD }, aside, handsOf(players, random));
        }));
      },
    };
  });
}

export function recordQuietPiece(name: QuietPiece): ReturnType<typeof perform> {
  const piece: Piece = PIECES[name];
  const bars = new Set(piece.notes.map(({ bar }) => bar)).size;
  return perform(Math.ceil(STARTS_SECONDS + bars * piece.beats * piece.beatSeconds + piece.ringsSeconds), piece.seed, (stage) => [...played(stage, piece), ...hums(stage, piece)]);
}
