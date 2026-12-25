/** @central Turns the lines of the fluid into singing. The height of a drifting singer in flow.ts is where the voice wants to be; the raga of the song decides where it may rest. While the line climbs the voice takes the rising notes of the raga, while it falls the falling ones, and it leaves a note only when the water has clearly carried it on. What is left between the water and the note stays as a small bend. The sideways push of the water opens and narrows the mouth, the second axis of the voice, and its speed is the breath. A phrase rests on a strong note of the raga, and on Sa when it comes home. A singer enters in one of five ways, which the feeling of the song chooses in turn: `after` the melody, `over` a whole group as one long line, in `canon` with a second singer in the same water, `emerging` from the last note of the melody, or `alone` from the bar line. While he sings, a drone holds Sa and its companion under him. */
import { EMOTIONS } from './emotions.ts';
import { linesOf, type Line, rehearse } from './flow.ts';
import { FOUR, placeOfBar } from './meter.ts';
import { comesHome, motifNumber, type PhraseNote, seedFrom } from './phrases.ts';
import { droneOf, noteOf, OCTAVE, octavesOf, pitchesOf, type Raga, RAGAS, type Singing } from './raga.ts';
import type { Song } from './songs.ts';
import { classOf } from './tuning.ts';

export type Way = 'after' | 'over' | 'canon' | 'emerging' | 'alone';

export interface Sung {
  readonly swaras: readonly SungSwara[];
  readonly bends: readonly number[];
  readonly mouths: readonly number[];
  readonly breaths: readonly number[];
}

export interface SungSwara {
  readonly at: number;
  readonly pitch: number;
  readonly touches: number | null;
  readonly sways: boolean;
}

export interface Entrance {
  readonly tick: number;
  readonly ticks: number;
  readonly sung: Sung;
}

export const SINGER = {
  from: [24, 17],
  lowest: 17,
  semitonesPerRung: 2,
  leavesBy: 0.6,
  restsFor: 0.28,
  bendCents: 18,
  widestBend: 35,
  breathRests: 0.45,
  lasts: 60,
  afterMelody: 4,
  canonLate: 24,
  startsOn: 4,
  drone: { from: 12, low: 8, plucks: [0, 16, 32, 48], strengths: [0.8, 1, 0.9, 0.85] },
} as const;

const nearest = (wanted: number, pitches: readonly number[]): number => pitches.reduce((best, pitch) => (Math.abs(pitch - wanted) < Math.abs(best - wanted) ? pitch : best));
const clamped = (value: number, most: number): number => Math.max(-most, Math.min(most, value));

export function singLine({ heights, pushes, speeds }: Line, { raga, sa }: Singing, span: number, lowFor: (opens: number) => number, isHome: boolean): Sung {
  const { up, down, strong, sways }: Raga = RAGAS[raga];
  const [floor, roof] = [Math.min(...heights), Math.max(...heights)];
  const shares = heights.map((height) => (height - floor) / Math.max(1e-6, roof - floor));
  const low = lowFor(shares[0]! * span);
  const wanted = shares.map((share) => low + span * share);
  const [from, to] = [Math.floor(low) - OCTAVE, Math.ceil(low + span) + OCTAVE];
  const [rising, falling] = [pitchesOf(sa, up, from, to), pitchesOf(sa, down, from, to)];
  const reachable = (current: number): readonly number[] => [current, ...rising.filter((pitch) => pitch > current), ...falling.filter((pitch) => pitch < current)];
  const last = heights.length - 1;
  const rests = Math.round(last * (1 - SINGER.restsFor));
  const homes = isHome ? (['S'] as const) : strong.filter((swara) => swara !== 'S');
  const homely = homes.flatMap((swara) => octavesOf(noteOf(sa, swara), from, to));
  const sung = [{ at: 0, pitch: nearest(wanted[0]!, rising) }];
  for (let moment = 1; moment < rests; moment++) {
    const { pitch: current } = sung.at(-1)!;
    const next = nearest(wanted[moment]!, reachable(current));
    if (Math.abs(wanted[moment]! - next) + SINGER.leavesBy < Math.abs(wanted[moment]! - current)) sung.push({ at: moment, pitch: next });
  }
  const home = nearest(wanted[rests]!, reachable(sung.at(-1)!.pitch).filter((pitch) => homely.includes(pitch)));
  if (home !== sung.at(-1)!.pitch) sung.push({ at: rests, pitch: home });
  const swaying = sways.map((swara) => noteOf(sa, swara));
  const heldAt = (moment: number): number => sung.findLast(({ at }) => at <= moment)!.pitch;
  const fastest = Math.max(1e-6, ...speeds);
  return {
    swaras: sung.map(({ at, pitch }, index) => ({
      at: at / last,
      pitch,
      touches: index > 0 && pitch > sung[index - 1]!.pitch ? falling.find((above) => above > pitch)! : null,
      sways: swaying.includes(classOf(pitch)),
    })),
    bends: wanted.map((height, moment) => (moment >= rests ? 0 : clamped((height - heldAt(moment)) * SINGER.bendCents, SINGER.widestBend))),
    mouths: pushes.map((push) => clamped(push / fastest, 1)),
    breaths: speeds.map((speed) => SINGER.breathRests + (1 - SINGER.breathRests) * (speed / fastest)),
  };
}

export const singsIn = (song: Song, bar: number): boolean => song.sings !== null && placeOfBar(bar).group % 2 === 0;

export function wayOf(song: Song, bar: number): Way {
  const { enters } = EMOTIONS[song.feels];
  return enters[Math.floor(placeOfBar(bar).groupsPlayed / 2) % enters.length]!;
}

const waterSeed = (song: Song, theme: number): number => seedFrom(song.seed, motifNumber(theme), 53);

export function rehearseNext(coming: readonly { readonly song: Song; readonly theme: number }[]): void {
  coming.find(({ song, theme }) => song.sings && rehearse(waterSeed(song, theme), EMOTIONS[song.feels].water) === 'rehearsing');
}

export function entrancesOf(song: Song, bar: number, phrase: readonly Pick<PhraseNote, 'tick' | 'pitch'>[]): readonly Entrance[] {
  const { sings } = song;
  if (!sings || !singsIn(song, bar)) return [];
  const { theme, group, repeat } = placeOfBar(bar);
  const { water, reach } = EMOTIONS[song.feels];
  const span = reach[1] * SINGER.semitonesPerRung;
  const lines = linesOf(waterSeed(song, theme), water, group / 2);
  const melody = phrase.at(-1)!;
  const { from, lowest, lasts, afterMelody, canonLate, startsOn } = SINGER;
  const sing = (singer: 0 | 1, tick: number, ticks: number, lowFor: (opens: number) => number = () => from[singer]): Entrance => ({ tick, ticks, sung: singLine(lines[singer]!, sings, span, lowFor, comesHome(song, bar)) });
  const outOfMelody = (opens: number): number => {
    const above = melody.pitch - opens - lowest;
    return lowest + above - OCTAVE * Math.floor(above / OCTAVE);
  };
  const ways: Readonly<Record<Way, () => readonly Entrance[]>> = {
    alone: () => [sing(0, 0, lasts)],
    after: () => [sing(0, Math.ceil((melody.tick + afterMelody) / startsOn) * startsOn, lasts)],
    emerging: () => [sing(0, melody.tick, lasts, outOfMelody)],
    canon: () => [sing(0, 0, lasts), ...(repeat === 0 ? [] : [sing(1, canonLate, lasts)])],
    over: () => (repeat === 0 ? [sing(0, 0, FOUR * lasts)] : []),
  };
  return ways[wayOf(song, bar)]();
}

export function dronePlucks(singing: Singing): readonly { readonly tick: number; readonly pitch: number; readonly strength: number }[] {
  const [other, sa] = droneOf(singing);
  const { from, low, plucks, strengths } = SINGER.drone;
  const string = (note: typeof sa, lowest: number): number => octavesOf(note, lowest, lowest + OCTAVE - 1)[0]!;
  const high = string(sa, from);
  return [string(other, low), high, high, high >= low + OCTAVE ? high - OCTAVE : high].map((pitch, index) => ({ tick: plucks[index]!, pitch, strength: strengths[index]! }));
}
