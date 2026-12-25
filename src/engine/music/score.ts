/** @central Lays out one bar of a song for all its voices. The high phrase speaks first, or on the ship a low arpeggio runs in its place. Brass sounds only when the moment has `power`. A little power gives one long breath for a whole group, which swells while the phrase is new and sinks before the third time, so that the voice in the middle may sing in the room the phrase leaves at the end of the bar. Great power gives overlapping breaths on every bar, and the middle makes way. A chord is never empty: when two songs cross and share none of its notes, that voice rests. The choir joins as far as the hour and the power call for it, on slower breaths at dusk. A machine adds its drums and its bass, which stays small until there is power. */
import { createRng } from '../rng/rng.ts';
import { FOUR, placeOfBar, TICKS, ticksOf } from './meter.ts';
import type { Mood } from './mood.ts';
import { arpeggioFor, phraseFor, seedFrom } from './phrases.ts';
import type { Song } from './songs.ts';
import { ladder, type PitchClass, type Pitches, sharedNotes, sounding, voicing } from './tuning.ts';

export const VOICE_NAMES = ['high', 'arpeggio', 'choir', 'middle', 'brass', 'kick', 'snare', 'hat', 'bass'] as const;
export type Voice = (typeof VOICE_NAMES)[number];

export interface Swells {
  readonly power: number;
  readonly choir: number;
  readonly isSlow: boolean;
}

export const NO_SWELLS: Swells = { power: 0, choir: 0, isSlow: false };

export interface Note {
  readonly voice: Voice;
  readonly tick: number;
  readonly ticks: number;
  readonly pitches: Pitches;
  readonly strength: number;
  readonly weight: number;
  readonly vibrato?: 'opening' | 'closing';
  readonly isLast?: boolean;
}

export const SCORE = {
  repeats: [0.8, 1, 0.9, 0.72],
  highRings: 12,
  brass: { from: 5, apart: 4, peakAt: 0.24, sinksBy: 0.5, rests: 0.12 },
  middle: { from: 19, rungs: 7, singsFromRepeat: 2, afterPhrase: 4, shortest: 12, glides: 3 },
  bass: { from: 0, atRest: 0.4 },
  choir: { from: 31, apart: 3, bars: 2 },
  power: { least: 0.06, great: 0.6, overlaps: 2, overlapped: 0.75 },
} as const;

export function brassSwell(share: number): number {
  const { peakAt, sinksBy, rests } = SCORE.brass;
  const eased = (value: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, value)));
  if (share <= peakAt) return eased(share / peakAt);
  if (share <= sinksBy) return rests + (1 - rests) * (1 - eased((share - peakAt) / (sinksBy - peakAt)));
  return rests * (1 - eased((share - sinksBy) / (1 - sinksBy)));
}

function middleCall(song: Song, bar: number, phraseEnds: number, notes: readonly PitchClass[]): readonly Note[] {
  const { repeat, group } = placeOfBar(bar);
  const { from, rungs, singsFromRepeat, afterPhrase, shortest, glides } = SCORE.middle;
  const section = song.sections[group]!;
  const random = createRng(seedFrom(song.seed, bar, 31));
  if (repeat < singsFromRepeat || random() >= section.answers) return [];
  const apart = ticksOf(section.finest);
  const starts: number[] = [];
  for (let tick = Math.ceil((phraseEnds + afterPhrase) / apart) * apart; tick <= TICKS - shortest; tick += apart) starts.push(tick);
  if (starts.length === 0) return [];
  const start = starts[Math.floor(random() ** 2 * starts.length)]!;
  const steps = ladder(notes, from, rungs);
  let rung = Math.floor(random() * steps.length);
  const next = (): number => {
    rung = Math.max(0, Math.min(steps.length - 1, rung + (random() < 0.5 ? -1 : 1) * (1 + Math.floor(random() * 2))));
    return steps[rung]!;
  };
  const pitches: Pitches = [steps[rung]!, ...Array.from({ length: glides - 1 }, next)];
  return [{ voice: 'middle', tick: start, ticks: TICKS - start, pitches, strength: 0.75 + 0.25 * random(), weight: 0.5 }];
}

const isGreat = ({ power }: Swells): boolean => power >= SCORE.power.great;

function chordOf(song: Song, bar: number, from: number, apart: number, bridge?: readonly PitchClass[]): Pitches | null {
  const harmony = song.harmonies[placeOfBar(bar).groupsPlayed % 2]!;
  return sounding(voicing(bridge ? sharedNotes(harmony, bridge) : harmony, from, apart));
}

function brassBreath(song: Song, bar: number, swells: Swells, bridge?: readonly PitchClass[]): readonly Note[] {
  const { least, overlaps, overlapped } = SCORE.power;
  if (swells.power < least || (!isGreat(swells) && placeOfBar(bar).repeat !== 0)) return [];
  const [bars, share] = isGreat(swells) ? [overlaps, overlapped] : [FOUR, 1];
  const pitches = chordOf(song, bar, SCORE.brass.from, SCORE.brass.apart, bridge);
  if (!pitches) return [];
  return [{ voice: 'brass', tick: 0, ticks: bars * TICKS, pitches, strength: share * swells.power, weight: 1 }];
}

function choirBreath(song: Song, bar: number, { power, choir, isSlow }: Swells, bridge?: readonly PitchClass[]): readonly Note[] {
  const { from, apart } = SCORE.choir;
  const bars = isSlow ? FOUR : SCORE.choir.bars;
  const strength = song.choir * Math.max(choir, power);
  if (strength < SCORE.power.least || bar % bars !== 0) return [];
  const pitches = chordOf(song, bar, from, apart, bridge);
  if (!pitches) return [];
  return [{ voice: 'choir', tick: 0, ticks: bars * TICKS, pitches, strength, weight: 0.8 }];
}

function machineOf({ machine, harmonies }: Song, bar: number, { power }: Swells): readonly Note[] {
  if (!machine) return [];
  const { group, groupsPlayed } = placeOfBar(bar);
  const [root] = voicing([harmonies[groupsPlayed % 2]![0]!], SCORE.bass.from, 0) as [number];
  const bass = machine.bass[group]!;
  const drum = (voice: Voice, ticks: readonly number[], quieter: number): readonly Note[] =>
    ticks.map((tick) => ({ voice, tick, ticks: 8, pitches: [0], strength: tick % 32 === 0 ? 1 : quieter, weight: tick % 32 === 0 ? 0.9 : 0.4 }));
  const depth = SCORE.bass.atRest + (1 - SCORE.bass.atRest) * power;
  return [
    ...drum('kick', machine.kicks[group]!, 0.85),
    ...drum('snare', machine.snares[group]!, 1),
    ...drum('hat', machine.hats[group]!, 0.6),
    ...bass.map((tick, index): Note => ({ voice: 'bass', tick, ticks: (bass[index + 1] ?? TICKS) - tick, pitches: [root], strength: depth * (index === 0 ? 1 : 0.8), weight: index === 0 ? 0.9 : 0.4 })),
  ];
}

export function scoreBar(song: Song, bar: number, mood: Mood, swells: Swells = NO_SWELLS, bridge?: readonly PitchClass[]): readonly Note[] {
  const { repeat } = placeOfBar(bar);
  const louder = SCORE.repeats[repeat]!;
  const phrase = phraseFor(song, bar, mood, bridge);
  const running = arpeggioFor(song, bar, bridge);
  const phraseEnds = (phrase.at(-1) ?? running.at(-1))?.tick ?? 0;
  const high = phrase.map(({ tick, pitch, strength, weight, isLast, hasVibrato }): Note => ({ voice: 'high', tick, ...(isLast && { isLast }), ...(hasVibrato && { vibrato: isLast ? 'closing' : 'opening' }), ticks: SCORE.highRings, pitches: [pitch], strength: strength * louder, weight }));
  const arpeggio = running.map(({ tick, pitch, strength, weight }): Note => ({ voice: 'arpeggio', tick, ticks: SCORE.highRings, pitches: [pitch], strength: strength * louder, weight }));
  return [...brassBreath(song, bar, swells, bridge), ...choirBreath(song, bar, swells, bridge), ...high, ...arpeggio, ...(isGreat(swells) ? [] : middleCall(song, bar, phraseEnds, bridge ?? song.scale)), ...machineOf(song, bar, swells)];
}
