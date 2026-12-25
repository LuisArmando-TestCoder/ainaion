/** @central Writes the high phrases the way melodies are built all over the world. Most of them arch or fall; they walk by small steps, leap rarely and turn back after a leap; a small cell of rhythm repeats inside them; the last note is the longest (Tierney, Russo and Patel 2011; McBride and others 2024; Huron). Groups pair up as question and answer, and the feeling of the song decides how long the answer waits before it comes home to the root. A motif is drawn once from the song's seed, and the sections of a theme turn it over, play it backwards, lift it or end it elsewhere, add ornaments on their finest grid and give it vibrato. What comes out is one bar that is then played four times. An arpeggio belongs to the ship alone; it stays low and in the middle, and while it runs there is no high phrase. */
import { createRng, type Rng } from '../rng/rng.ts';
import { FOUR, type Grid, placeOfBar, TICKS, ticksOf } from './meter.ts';
import { type Contour, type Contours, colourCents, EMOTIONS, type Feeling } from './emotions.ts';
import type { Mood } from './mood.ts';
import type { Section, Song, Turn } from './songs.ts';
import { classOf, ladder, nearestAmong, type PitchClass } from './tuning.ts';

export interface PhraseNote {
  readonly tick: number;
  readonly pitch: number;
  readonly strength: number;
  readonly weight: number;
  readonly isLast?: boolean;
  readonly hasVibrato?: boolean;
  readonly leansCents?: number;
}

interface Step {
  readonly tick: number;
  readonly rung: number;
  readonly weight: number;
  readonly isOrnament?: boolean;
}

export const PHRASE = {
  rungs: 9,
  motifGrid: 8,
  peaksAt: [0.4, 0.65],
  farthestStep: 2,
  leap: 3,
  leaps: 0.35,
  liftsBy: 2,
  ornamentWeight: 0.2,
  ornamentStrength: 0.45,
  busyAdds: 1,
  calmTakes: 1,
  returning: [0, 0, 1, 0],
  arpeggio: { from: 17, rungs: 4 },
} as const;

export function seedFrom(...parts: readonly number[]): number {
  return parts.reduce((hash, part) => Math.imul(hash ^ (part + 0x9e3779b9), 0x85ebca6b) ^ (hash >>> 13), 0x2545f491) >>> 0;
}

const folded = (rung: number): number => {
  const top = PHRASE.rungs - 1;
  const within = ((rung % (2 * top)) + 2 * top) % (2 * top);
  return within > top ? 2 * top - within : within;
};

const between = ([least, most]: readonly [number, number], random: Rng): number => least + Math.floor(random() * (most - least + 1));

export const motifNumber = (theme: number): number => Math.floor(theme / FOUR) * 2 + PHRASE.returning[theme % FOUR]!;

function contourFrom(contours: Contours, chance: number): Contour {
  let left = chance;
  const kinds = Object.keys(contours) as Contour[];
  return kinds.find((kind) => (left -= contours[kind]) < 0) ?? 'arch';
}

function heightOn(contour: Contour, share: number, peaksAt: number): number {
  if (contour === 'fall') return 1 - share;
  if (contour === 'rise') return share;
  if (contour === 'wave') return 0.5 + 0.5 * Math.sin(2 * Math.PI * share);
  return share < peaksAt ? share / peaksAt : (1 - share) / (1 - peaksAt);
}

function rhythmOf(notes: number, room: number, random: Rng): readonly number[] {
  const count = Math.min(notes, room + 1);
  const widest = Math.max(1, Math.round((2 * room) / Math.max(1, count - 1)) - 1);
  const cell = [1 + Math.floor(random() * widest), 1 + Math.floor(random() * widest)];
  const onsets = (): readonly number[] => Array.from({ length: count - 1 }).reduce<readonly number[]>((made, _, index) => [...made, made.at(-1)! + cell[index % 2]!], [0]);
  while (onsets().at(-1)! > room && Math.max(...cell) > 1) cell[cell[0]! >= cell[1]! ? 0 : 1]! -= 1;
  return onsets();
}

export function rungsAlong(count: number, { contours, reach: ranges }: Pick<Feeling, 'contours' | 'reach'>, random: Rng): readonly number[] {
  const contour = contourFrom(contours, random());
  const peaksAt = PHRASE.peaksAt[0] + (PHRASE.peaksAt[1] - PHRASE.peaksAt[0]) * random();
  const reach = between(ranges, random);
  const lowest = Math.floor(random() * (PHRASE.rungs - reach));
  const leapsAt = random() < PHRASE.leaps ? 1 + Math.floor(random() * Math.max(1, count - 2)) : -1;
  const rungs = [Math.round(lowest + reach * heightOn(contour, 0, peaksAt))];
  for (let index = 1; index < count; index++) {
    const before = rungs[index - 1]!;
    const wanted = Math.round(lowest + reach * heightOn(contour, index / Math.max(1, count - 1), peaksAt)) - before;
    const way = Math.sign(wanted) || (random() < 0.5 ? -1 : 1);
    const cameFrom = before - (rungs[index - 2] ?? before);
    if (Math.abs(cameFrom) >= PHRASE.leap) rungs.push(before - Math.sign(cameFrom));
    else if (index === leapsAt) rungs.push(before + way * PHRASE.leap);
    else rungs.push(before + way * Math.min(PHRASE.farthestStep, Math.max(1, Math.abs(wanted))));
  }
  return rungs.map(folded);
}

function motifOf(song: Song, theme: number, grid: Grid): readonly Step[] {
  const random = createRng(seedFrom(song.seed, motifNumber(theme)));
  const apart = ticksOf(grid);
  const count = between(song.notes, random);
  const onsets = rhythmOf(count, Math.floor((song.speaks - 1) / apart), random);
  return rungsAlong(onsets.length, EMOTIONS[song.feels], random).map((rung, index) => ({ tick: onsets[index]! * apart, rung, weight: index === 0 ? 1 : index === onsets.length - 1 ? 0.9 : 0.35 + 0.5 * random() }));
}

const TURNS: Readonly<Record<Turn, (steps: readonly Step[]) => readonly Step[]>> = {
  plain: (steps) => steps,
  answer: (steps) => steps.map((step, index) => (index >= steps.length - 2 ? { ...step, rung: folded(step.rung + (step.rung > PHRASE.rungs / 2 ? -2 : 2)) } : step)),
  mirror: (steps) => steps.map((step) => ({ ...step, rung: folded(2 * steps[0]!.rung - step.rung) })),
  backwards: (steps) => steps.map((step) => ({ ...step, tick: steps.at(-1)!.tick - step.tick })).reverse(),
  lift: (steps) => steps.map((step) => ({ ...step, rung: folded(step.rung + PHRASE.liftsBy) })),
};

function ornamented(steps: readonly Step[], count: number, grid: Grid, random: Rng): readonly Step[] {
  const apart = ticksOf(grid);
  const added: Step[] = [];
  const taken = new Set(steps.map(({ tick }) => tick));
  const targets = steps.slice(1);
  for (let index = 0; index < count && targets.length > 0; index++) {
    const [target] = targets.splice(Math.floor(random() * targets.length), 1) as [Step];
    const tick = target.tick - apart;
    if (taken.has(tick)) continue;
    taken.add(tick);
    added.push({ tick, rung: folded(target.rung + (random() < 0.5 ? 1 : -1)), weight: PHRASE.ornamentWeight, isOrnament: true });
  }
  return [...steps, ...added].sort((a, b) => a.tick - b.tick);
}

const gridWithin = (finest: Grid): Grid => (finest < PHRASE.motifGrid ? finest : PHRASE.motifGrid);

export function ornamentsFor({ ornaments }: Section, { energy, tiredness, calm }: Mood): number {
  if (ornaments === 0) return 0;
  return Math.max(0, Math.round(ornaments + PHRASE.busyAdds * energy - PHRASE.calmTakes * calm - (ornaments + PHRASE.busyAdds) * tiredness));
}

export function arpeggioFor(song: Song, bar: number, bridge?: readonly PitchClass[]): readonly PhraseNote[] {
  const { group, groupsPlayed } = placeOfBar(bar);
  const grid = song.machine?.arpeggio[group];
  if (!grid) return [];
  const rungs = ladder(song.harmonies[groupsPlayed % 2]!, PHRASE.arpeggio.from, PHRASE.arpeggio.rungs);
  const apart = ticksOf(grid);
  const turns = 2 * (rungs.length - 1);
  return Array.from({ length: TICKS / apart }, (_, index) => {
    const at = (index + groupsPlayed) % turns;
    const pitch = rungs[at < rungs.length ? at : turns - at]!;
    return { tick: index * apart, pitch: bridge ? nearestAmong(pitch, bridge) : pitch, strength: index % (16 / apart) === 0 ? 0.85 : 0.55, weight: index % 2 === 0 ? 0.8 : 0.3 };
  });
}

export function comesHome(song: Song, bar: number): boolean {
  const { group, theme } = placeOfBar(bar);
  const closesTheme = group === FOUR - 1;
  const homes: Readonly<Record<Feeling['resolves'], boolean>> = { answer: group % 2 === 1, theme: closesTheme, round: closesTheme && theme % FOUR === FOUR - 1, never: false };
  return homes[EMOTIONS[song.feels].resolves];
}

export function phraseFor(song: Song, bar: number, mood: Mood, bridge?: readonly PitchClass[]): readonly PhraseNote[] {
  const { group, theme, groupsPlayed } = placeOfBar(bar);
  const section = song.sections[group]!;
  const harmony = song.harmonies[groupsPlayed % 2]!;
  const settled = (note: PhraseNote): PhraseNote => (bridge ? { ...note, pitch: nearestAmong(note.pitch, bridge) } : note);
  if (song.machine?.arpeggio[group]) return [];
  const rungs = ladder(song.scale, song.from, PHRASE.rungs);
  const random = createRng(seedFrom(song.seed, theme, group, 7));
  const turned = TURNS[section.turn](motifOf(song, theme, gridWithin(section.finest)));
  const last = turned.length - 1;
  const [root, ...others] = harmony;
  const closing = comesHome(song, bar) || others.every((note) => note === root) ? [root!] : others.filter((note) => note !== root);
  const leaning = (rung: number, notes: readonly PitchClass[]): number => rungs.reduce((best, pitch, at) => (notes.includes(classOf(pitch)) && Math.abs(at - rung) < Math.abs(best - rung) ? at : best), Infinity);
  const steps = turned.map((step, index) => (index === last ? { ...step, rung: leaning(step.rung, closing) } : index === 0 ? { ...step, rung: leaning(step.rung, harmony) } : step));
  const opens = steps[0]!.tick;
  const ends = steps[last]!.tick;
  const { vibrato } = section;
  const { colour } = EMOTIONS[song.feels];
  const home = ladder([root!], 0, 1)[0]!;
  const leansCents = (pitch: number): number => (bridge || harmony.includes(classOf(pitch)) ? 0 : colourCents(colour, pitch, home));
  return ornamented(steps, ornamentsFor(section, mood), section.finest, random).map(({ tick, rung, weight, isOrnament }) =>
    settled({
      tick,
      pitch: rungs[rung]!,
      strength: isOrnament ? PHRASE.ornamentStrength : 0.6 + 0.4 * weight,
      weight,
      isLast: tick === ends,
      leansCents: leansCents(rungs[rung]!),
      hasVibrato: (tick === opens && (vibrato === 'start' || vibrato === 'both')) || (tick === ends && (vibrato === 'end' || vibrato === 'both')),
    }),
  );
}
