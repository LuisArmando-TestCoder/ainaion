/** @central Lays out one bar of a song for all its voices. The high phrase speaks first, or on the ship a low arpeggio runs in its place. Brass sounds only when the moment has `power`. A little power gives one long breath for a whole group, which swells while the phrase is new and sinks before the third time, so that the voice in the middle may sing in the room the phrase leaves at the end of the bar. Great power gives overlapping breaths on every bar, and the middle makes way. The voice in the middle sings the phrase again, lower, and brings the home note that the phrase holds back. The `shadow` is the phrase four times slower, one phrase to a group, so the same melody moves at two speeds at once. The `endless` line climbs or falls through three octaves at a time, louder in the middle than at its ends, so it goes on forever; it grows through a question and its answer and leaves the last bar empty, a breath before the next question. In every question the singer of the song takes the place of the middle voice over his drone, and the melody steps back; he rests while two songs cross. A chord is never empty: when two songs cross and share none of its notes, that voice rests. The choir joins as far as the hour and the power call for it, on slower breaths at dusk. A machine adds its drums and its bass, which stays small until there is power. */
import { createRng } from '../rng/rng.ts';
import { FOUR, placeOfBar, TICKS, ticksOf } from './meter.ts';
import { EMOTIONS } from './emotions.ts';
import type { Mood } from './mood.ts';
import { arpeggioFor, comesHome, PHRASE, phraseFor, type PhraseNote, seedFrom } from './phrases.ts';
import { ledVoices } from './led.ts';
import { dronePlucks, entrancesOf, singsIn, type Sung } from './singer.ts';
import type { Song } from './songs.ts';
import { ladder, nearestAmong, type PitchClass, type Pitches, sharedNotes, sounding, TUNING, voicing } from './tuning.ts';

export const VOICE_NAMES = ['high', 'arpeggio', 'choir', 'middle', 'shadow', 'endless', 'singer', 'drone', 'brass', 'kick', 'snare', 'hat', 'bass'] as const;
export type Voice = (typeof VOICE_NAMES)[number];

export interface Swells {
  readonly power: number;
  readonly choir: number;
  readonly isSlow: boolean;
}

export const NO_SWELLS: Swells = { power: 0, choir: 0, isSlow: false };

export interface Touch {
  readonly leansCents: number;
  readonly slidesCents: number;
  readonly cloud: number;
}

export interface Note {
  readonly voice: Voice;
  readonly tick: number;
  readonly ticks: number;
  readonly pitches: Pitches;
  readonly strength: number;
  readonly weight: number;
  readonly vibrato?: 'opening' | 'closing';
  readonly isLast?: boolean;
  readonly touch?: Touch;
  readonly sung?: Sung;
}

export const SCORE = {
  repeats: [0.8, 1, 0.9, 0.72],
  highRings: 12,
  brass: { from: 5, apart: 4, peakAt: 0.24, sinksBy: 0.5, rests: 0.12 },
  middle: { from: 19, singsFromRepeat: 2, afterPhrase: 4, shortest: 12 },
  shadow: { from: 17, slower: FOUR, overlaps: 1.3 },
  endless: { from: 12, octaves: 3, steps: 2 * FOUR - 1, bars: 2, atRest: 0.45 },
  bass: { from: 0, atRest: 0.4 },
  singer: { makesRoom: 0.6, droneRings: 80, weight: 0.6 },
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

const lowered = (pitch: number, from: number): number => from + ((((pitch - from) % TUNING.stepsPerOctave) + TUNING.stepsPerOctave) % TUNING.stepsPerOctave);

function shadowOf(song: Song, bar: number, phrase: readonly PhraseNote[]): readonly Note[] {
  const { shadow } = EMOTIONS[song.feels];
  if (shadow === 0) return [];
  const { from, slower, overlaps } = SCORE.shadow;
  const { repeat } = placeOfBar(bar);
  const steps = phrase.filter(({ weight }) => weight > PHRASE.ornamentWeight);
  return steps.flatMap(({ tick, pitch, weight }, index): readonly Note[] => {
    const starts = tick * slower;
    if (Math.floor(starts / TICKS) !== repeat) return [];
    const ends = (steps[index + 1]?.tick ?? TICKS) * slower;
    return [{ voice: 'shadow', tick: starts - repeat * TICKS, ticks: (ends - starts) * overlaps, pitches: [lowered(pitch, from)], strength: shadow, weight }];
  });
}

export function endlessShare(pitch: number): number {
  const { from, octaves } = SCORE.endless;
  return Math.sin((Math.PI * Math.max(0, Math.min(1, (pitch - from) / (octaves * TUNING.stepsPerOctave))))) ** 2;
}

function endlessLine(song: Song, bar: number, { power }: Swells, notes: readonly PitchClass[]): readonly Note[] {
  const { endless } = EMOTIONS[song.feels];
  const { from, octaves, steps, bars, atRest } = SCORE.endless;
  const step = bar % (steps + 1);
  if (endless === 0 || step === steps) return [];
  const rungs = ladder(notes, from, notes.length);
  const climbed = (Math.floor(bar / (steps + 1)) * steps + step) % rungs.length;
  const lowest = rungs[endless > 0 ? climbed : rungs.length - 1 - climbed]!;
  const pitches: Pitches = [lowest, ...Array.from({ length: octaves - 1 }, (_, octave) => lowest + (octave + 1) * TUNING.stepsPerOctave)];
  return [{ voice: 'endless', tick: 0, ticks: bars * TICKS, pitches, strength: Math.abs(endless) * (atRest + (1 - atRest) * power) * ((step + 1) / steps), weight: 0.5 }];
}

function middleCall(song: Song, bar: number, phrase: readonly Pick<PhraseNote, 'tick' | 'pitch'>[], notes: readonly PitchClass[]): readonly Note[] {
  const { repeat, group, groupsPlayed } = placeOfBar(bar);
  const { from, singsFromRepeat, afterPhrase, shortest } = SCORE.middle;
  const phraseEnds = phrase.at(-1)!.tick;
  const section = song.sections[group]!;
  const random = createRng(seedFrom(song.seed, bar, 31));
  if (repeat < singsFromRepeat || random() >= section.answers) return [];
  const apart = ticksOf(section.finest);
  const starts: number[] = [];
  for (let tick = Math.ceil((phraseEnds + afterPhrase) / apart) * apart; tick <= TICKS - shortest; tick += apart) starts.push(tick);
  if (starts.length === 0) return [];
  const start = starts[Math.floor(random() ** 2 * starts.length)]!;
  const sung = [phrase[0]!.pitch, Math.max(...phrase.map(({ pitch }) => pitch))].map((pitch) => lowered(pitch, from)) as [number, number];
  const root = song.harmonies[groupsPlayed % 2]![0]!;
  const bringsHome = group % 2 === 1 && !comesHome(song, bar) && EMOTIONS[song.feels].resolves !== 'never';
  const rests = bringsHome ? nearestAmong(ladder([root], from, 1)[0]!, notes) : lowered(phrase.at(-1)!.pitch, from);
  const pitches: Pitches = [...sung, rests];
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

function singing(song: Song, bar: number, phrase: readonly Pick<PhraseNote, 'tick' | 'pitch'>[]): readonly Note[] {
  const { weight, droneRings } = SCORE.singer;
  const lines = entrancesOf(song, bar, phrase).map(({ tick, ticks, sung }): Note => ({ voice: 'singer', tick, ticks, pitches: [sung.swaras[0]!.pitch, ...sung.swaras.slice(1).map(({ pitch }) => pitch)], strength: 1, weight, sung }));
  const drone = song.machine || !song.sings || !singsIn(song, bar) ? [] : dronePlucks(song.sings).map(({ tick, pitch, strength }): Note => ({ voice: 'drone', tick, ticks: droneRings, pitches: [pitch], strength, weight }));
  return [...lines, ...drone];
}

export function scoreBar(song: Song, bar: number, mood: Mood, swells: Swells = NO_SWELLS, bridge?: readonly PitchClass[]): readonly Note[] {
  if (song.isLedByDrone && song.sings) return [...brassBreath(song, bar, swells, bridge), ...choirBreath(song, bar, swells, bridge), ...ledVoices(song, song.sings, bar, bridge)];
  const { repeat, group } = placeOfBar(bar);
  const isSung = !bridge && singsIn(song, bar);
  const louder = SCORE.repeats[repeat]! * (isSung ? SCORE.singer.makesRoom : 1);
  const phrase = phraseFor(song, bar, mood, bridge);
  const running = arpeggioFor(song, bar, bridge);
  const { slides, clouds } = EMOTIONS[song.feels];
  const cloud = (clouds * group) / (FOUR - 1);
  const notes = bridge ?? song.scale;
  const spoken = phrase.length > 0 ? phrase : running;
  const high = phrase.map(({ tick, pitch, strength, weight, isLast, hasVibrato, leansCents = 0 }): Note => ({ voice: 'high', tick, ...(isLast && { isLast }), ...(hasVibrato && { vibrato: isLast ? 'closing' : 'opening' }), touch: { leansCents, slidesCents: hasVibrato ? slides : 0, cloud }, ticks: SCORE.highRings, pitches: [pitch], strength: strength * louder, weight }));
  const arpeggio = running.map(({ tick, pitch, strength, weight }): Note => ({ voice: 'arpeggio', tick, ticks: SCORE.highRings, pitches: [pitch], strength: strength * louder, weight }));
  return [...brassBreath(song, bar, swells, bridge), ...choirBreath(song, bar, swells, bridge), ...high, ...arpeggio, ...shadowOf(song, bar, phrase), ...endlessLine(song, bar, swells, notes), ...(isSung ? singing(song, bar, spoken) : isGreat(swells) ? [] : middleCall(song, bar, spoken, notes)), ...machineOf(song, bar, swells)];
}
