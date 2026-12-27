/** @central Songs led by their drone. One slow voice carries the whole melody, a single line of the fluid over four bars, in tune and without bends, while the drone holds Sa and its companion and a soft pad doubles every note he holds. A note that rubs against the drone by a semitone only passes, and the line then moves on to one that agrees. Nothing else has a melody: twice in a bar the high voice adds one tone that is in pure harmony with Sa and with every note held while it rings. While two songs cross the line rests and the high voice keeps to the notes they share. */
import { EMOTIONS } from './emotions.ts';
import { type Line, linesOf } from './flow.ts';
import { FOUR, placeOfBar, TICKS } from './meter.ts';
import { comesHome } from './phrases.ts';
import { droneOf, noteOf, OCTAVE, octavesOf, pitchesOf, type Raga, RAGAS, type Singing } from './raga.ts';
import type { Note } from './score.ts';
import { dronePlucks, type Sung, type SungSwara, waterSeed } from './singer.ts';
import type { Song } from './songs.ts';
import { isConsonant, ladder, nearestOf, type PitchClass, PITCH_CLASSES, TUNING } from './tuning.ts';

export const LED = {
  from: 17,
  semitones: 12,
  holds: 5,
  passes: 2,
  farthest: 5,
  restsFor: 0.28,
  overlaps: 16,
  leavesBy: 0.6,
  strength: 1,
  pad: 0.9,
  padRings: 1.3,
  droneRings: 80,
  harmony: { ticks: [16, 48], above: [3, 8], rungs: 9, rings: 32, strength: 0.7 },
  weight: { line: 0.6, harmony: 0.5 },
} as const;

const GROUP_TICKS = FOUR * TICKS;

const semitonesApart = (one: PitchClass, other: PitchClass): number => {
  const apart = Math.abs(PITCH_CLASSES.indexOf(one) - PITCH_CLASSES.indexOf(other));
  return Math.min(apart, OCTAVE - apart);
};

export const rubs = (pitch: number, singing: Singing): boolean => droneOf(singing).some((string) => semitonesApart(PITCH_CLASSES[pitch % TUNING.stepsPerOctave]!, string) === 1);

export function slowLine({ heights, pushes }: Line, singing: Singing, isHome: boolean): Sung {
  const { up, down, strong }: Raga = RAGAS[singing.raga];
  const { from, semitones, holds, passes, farthest, restsFor, leavesBy } = LED;
  const [floor, roof] = [Math.min(...heights), Math.max(...heights)];
  const wanted = heights.map((height) => from + (semitones * (height - floor)) / Math.max(1e-6, roof - floor));
  const [rising, falling] = [up, down].map((way) => pitchesOf(singing.sa, way, from, from + semitones)) as [readonly number[], readonly number[]];
  const reachable = (current: number): readonly number[] => [...rising.filter((pitch) => pitch > current), ...falling.filter((pitch) => pitch < current)];
  const inReach = (current: number): readonly number[] => reachable(current).filter((pitch) => Math.abs(pitch - current) <= farthest);
  const agreeing = (pitches: readonly number[]): readonly number[] => pitches.filter((pitch) => !rubs(pitch, singing));
  const last = heights.length - 1;
  const rests = Math.round(last * (1 - restsFor));
  const held = [{ at: 0, pitch: nearestOf(wanted[0]!, agreeing(rising)) }];
  for (let moment = 1; moment <= rests - holds; moment++) {
    const { at, pitch: current } = held.at(-1)!;
    const isRubbing = rubs(current, singing);
    if (moment - at < (isRubbing ? passes : holds)) continue;
    const mayRub = !isRubbing && moment <= rests - holds - passes;
    const next = nearestOf(wanted[moment]!, mayRub ? inReach(current) : agreeing(inReach(current)));
    const [stays, goes] = [current, next].map((pitch) => Math.abs(wanted[moment]! - pitch)) as [number, number];
    if (isRubbing || goes + leavesBy < stays) held.push({ at: moment, pitch: next });
  }
  const homes = (isHome ? (['S'] as const) : strong.filter((swara) => swara !== 'S')).flatMap((swara) => octavesOf(noteOf(singing.sa, swara), from, from + semitones));
  const { pitch: before } = held.at(-1)!;
  const home = nearestOf(before, [before, ...reachable(before)].filter((pitch) => homes.includes(pitch)));
  if (home !== before) held.push({ at: rests, pitch: home });
  return {
    swaras: held.map(({ at, pitch }): SungSwara => ({ at: at / last, pitch, touches: null, sways: false })),
    bends: heights.map(() => 0),
    mouths: pushes.map((push) => push / Math.max(1e-6, ...pushes.map(Math.abs))),
    breaths: heights.map(() => 1),
  };
}

export function lineOf(song: Song, sings: Singing, bar: number): Sung {
  const { theme, group } = placeOfBar(bar);
  const lines = linesOf(waterSeed(song, theme), EMOTIONS[song.feels].water, Math.floor(group / 2));
  return slowLine(lines[group % 2]!, sings, comesHome(song, bar));
}

interface Held {
  readonly pitch: number;
  readonly starts: number;
  readonly ends: number;
}

const heldIn = ({ swaras }: Sung): readonly Held[] => {
  const ticks = GROUP_TICKS + LED.overlaps;
  return swaras.map(({ at, pitch }, index) => ({ pitch, starts: at * ticks, ends: (swaras[index + 1]?.at ?? 1) * ticks }));
};

function harmonyTones(song: Song, sings: Singing, held: readonly Held[], repeat: number, notes: readonly PitchClass[]): readonly Note[] {
  const { ticks, above, rungs, rings, strength } = LED.harmony;
  const [sa] = octavesOf(sings.sa, 0, OCTAVE - 1) as [number];
  const agreeing = ladder(notes, song.from, rungs).filter((pitch) => isConsonant(pitch, sa) && !rubs(pitch, sings));
  return ticks.flatMap((tick, index): readonly Note[] => {
    const now = repeat * TICKS + tick;
    const sounding = held.filter(({ starts, ends }) => starts < now + rings && ends > now);
    const tones = agreeing.filter((pitch) => sounding.every((under) => isConsonant(pitch, under.pitch)));
    return tones.length === 0 ? [] : [{ voice: 'high', tick, ticks: rings, pitches: [nearestOf(song.from + above[index]!, tones)], strength, weight: LED.weight.harmony }];
  });
}

export function ledVoices(song: Song, sings: Singing, bar: number, bridge?: readonly PitchClass[]): readonly Note[] {
  const { repeat } = placeOfBar(bar);
  if (bridge) return harmonyTones(song, sings, [], repeat, bridge);
  const { overlaps, strength, pad, padRings, droneRings, weight } = LED;
  const sung = lineOf(song, sings, bar);
  const held = heldIn(sung);
  const [first, ...others] = sung.swaras.map(({ pitch }) => pitch) as [number, ...number[]];
  const line: readonly Note[] = repeat === 0 ? [{ voice: 'singer', tick: 0, ticks: GROUP_TICKS + overlaps, pitches: [first, ...others], strength, weight: weight.line, sung }] : [];
  const pads = held
    .filter(({ pitch, starts }) => Math.floor(starts / TICKS) === repeat && !rubs(pitch, sings))
    .map(({ pitch, starts, ends }): Note => ({ voice: 'shadow', tick: starts - repeat * TICKS, ticks: (ends - starts) * padRings, pitches: [pitch], strength: pad, weight: weight.line }));
  const drone = dronePlucks(sings).map((pluck): Note => ({ voice: 'drone', tick: pluck.tick, ticks: droneRings, pitches: [pluck.pitch], strength: pluck.strength, weight: weight.line }));
  return [...line, ...pads, ...drone, ...harmonyTones(song, sings, held, repeat, song.scale)];
}
