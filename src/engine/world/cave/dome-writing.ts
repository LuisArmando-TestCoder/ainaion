/** @central Writes a long text round the inside of the great dome, as in a painted cupola. The dome is taken as one smooth round wall whose profile is felt from its axis, so a line of writing keeps its height and leans in with the wall. The text goes round in rings from the floor up: a ring stops at the ways in, every passage gets a share of it that grows with its length, and all are written in the largest letters that fit. DOME_WRITING says where the rings lie, how large the letters may be, and how far up its ring each passage hangs, taken in turn; `sways` is the least room it keeps to hang higher or lower in. */
import { DOME_PASSAGES, WRITTEN_DOME } from '../script/dome-text.ts';
import { KNITTED, SIGNS } from '../script/lettering.ts';
import { brokenAt, brokenInto, textHeight, typeset, type SetText } from '../script/typeset.ts';
import { CHAMBERS } from './cave-look.ts';
import type { CavePlace } from './cave-plan.ts';
import type { CaveShape } from './cave-shape.ts';
import type { WallSign } from './cave-writing.ts';

export const DOME_WRITING = {
  rings: [{ from: 1.2, to: 7.6, passages: 10 }, { from: 9, to: 16.4, passages: 8 }],
  heights: [1, 0.1, 0.7, 0],
  mostLetter: 0.9,
  leastLetter: 0.4,
  margin: 1.1,
  sways: 1.3,
  feels: { from: 1, up: 0.5, out: 0.1, ways: 24, turns: 240, beyond: 1.12 },
} as const;

type Ring = (typeof DOME_WRITING.rings)[number];

interface WallHeight {
  readonly along: number;
  readonly radius: number;
  readonly up: number;
}

interface Dome {
  readonly place: CavePlace;
  readonly profile: readonly WallHeight[];
}

interface Arc {
  readonly from: number;
  readonly turn: number;
}

interface Fitted {
  readonly text: SetText;
  readonly letter: number;
}

const FULL_TURN = 2 * Math.PI;

function metresToRock(shape: CaveShape, { at, radius }: CavePlace, angle: number, up: number): number {
  const { feels } = DOME_WRITING;
  const most = radius * feels.beyond;
  for (let metres = radius * 0.3; metres < most; metres += feels.out) {
    const column = shape.column(at[0] + metres * Math.sin(angle), at[2] + metres * Math.cos(angle));
    if (!column || shape.rock(column, at[1] + up) > 0) return metres;
  }
  return Infinity;
}

const middleOf = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

function domeOf(shape: CaveShape): Dome {
  const place = shape.plan.places.find(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.name === WRITTEN_DOME)!;
  const { feels, rings } = DOME_WRITING;
  const profile: WallHeight[] = [];
  for (let up = feels.from; (profile.at(-1)?.along ?? 0) < rings.at(-1)!.to + 1; up += feels.up) {
    const radius = middleOf(Array.from({ length: feels.ways }, (_, way) => metresToRock(shape, place, (way / feels.ways) * FULL_TURN, up)));
    const last = profile.at(-1);
    profile.push({ along: last ? last.along + Math.hypot(radius - last.radius, up - last.up) : up, radius, up });
  }
  return { place, profile };
}

interface WallPoint {
  readonly radius: number;
  readonly up: number;
  readonly leans: number;
}

function wallAt({ profile }: Dome, along: number): WallPoint {
  const next = Math.max(1, profile.findIndex((height) => height.along >= along));
  const [low, high] = [profile[next - 1]!, profile[next]!];
  const share = (along - low.along) / (high.along - low.along);
  return { radius: low.radius + (high.radius - low.radius) * share, up: low.up + (high.up - low.up) * share, leans: Math.atan2(low.radius - high.radius, high.up - low.up) };
}

function openArcs(shape: CaveShape, dome: Dome, { from, to }: Ring): readonly Arc[] {
  const { turns, beyond } = DOME_WRITING.feels;
  const heights = [from, (from + to) / 2, to].map((along) => wallAt(dome, along));
  const isWall = Array.from({ length: turns }, (_, step) => heights.every(({ radius, up }) => metresToRock(shape, dome.place, FULL_TURN / 2 - (step / turns) * FULL_TURN, up) < radius * beyond));
  const firstGap = isWall.indexOf(false);
  if (firstGap < 0) return [{ from: FULL_TURN / 2, turn: FULL_TURN }];
  const arcs: { from: number; steps: number }[] = [];
  for (let step = firstGap; step < firstGap + turns; step++) {
    if (!isWall[step % turns]) continue;
    if (isWall[(step - 1) % turns]) arcs.at(-1)!.steps++;
    else arcs.push({ from: step, steps: 1 });
  }
  return arcs.map(({ from: start, steps }) => ({ from: FULL_TURN / 2 - (start / turns) * FULL_TURN, turn: (steps / turns) * FULL_TURN }));
}

function fitted(passage: string, wide: number, tall: number): Fitted | undefined {
  let [low, high] = [DOME_WRITING.leastLetter as number, DOME_WRITING.mostLetter as number];
  const linesIn = (letter: number): number => brokenAt(KNITTED, passage, wide / letter).length;
  const fits = (letter: number): boolean => textHeight(KNITTED, linesIn(letter)) * letter <= tall;
  const setIn = (letter: number): Fitted => ({ text: typeset(KNITTED, brokenInto(KNITTED, passage, linesIn(letter))), letter });
  if (fits(high)) return setIn(high);
  if (!fits(low)) return undefined;
  for (let halving = 0; halving < 12; halving++) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return setIn(low);
}

const weightOf = (passage: string): number => Math.sqrt(passage.length);
const weigh = (passages: readonly string[]): number => passages.reduce((sum, passage) => sum + weightOf(passage), 0);

function sharedOut(passages: readonly string[], arcs: readonly Arc[]): readonly (readonly string[])[] {
  const whole = arcs.reduce((sum, { turn }) => sum + turn, 0);
  let [first, turned] = [0, 0];
  return arcs.map(({ turn }) => {
    turned += turn;
    const last = passages.findIndex((_, index) => weigh(passages.slice(0, index + 1)) > (turned / whole) * weigh(passages) + weightOf(passages[index]!) / 2);
    const own = passages.slice(first, last < 0 ? passages.length : last);
    first += own.length;
    return own;
  });
}

function writtenAt(dome: Dome, ring: Ring, passage: string, arc: Arc, height: number): WallSign[] {
  const wide = arc.turn * wallAt(dome, ring.to).radius - 2 * DOME_WRITING.margin;
  const set = fitted(passage, wide, ring.to - ring.from - DOME_WRITING.sways);
  if (!set) throw new Error(`The dome has no room for "${passage}"`);
  const { text, letter } = set;
  const spare = ring.to - ring.from - textHeight(KNITTED, text.lines) * letter;
  const top = ring.to - spare * (1 - height) - letter;
  const { at: [x, floor, z] } = dome.place;
  return text.signs.map(({ sign, x: left, line }): WallSign => {
    const { radius, up, leans } = wallAt(dome, top - line * KNITTED.line * letter);
    const metres = (left - text.width / 2 + SIGNS[sign]!.width / 2) * letter;
    const angle = arc.from - arc.turn / 2 - metres / radius;
    const [east, north] = [Math.sin(angle), Math.cos(angle)];
    const [sine, cosine] = [Math.sin(leans), Math.cos(leans)];
    return {
      sign,
      at: [x + radius * east, floor + up, z + radius * north],
      across: [-north, 0, east],
      up: [-sine * east, cosine, -sine * north],
      out: [-cosine * east, -sine, -cosine * north],
      size: letter,
      phase: metres,
      message: passage,
    };
  });
}

function writtenInRing(shape: CaveShape, dome: Dome, ring: Ring, passages: readonly string[]): WallSign[] {
  const arcs = openArcs(shape, dome, ring);
  const { heights } = DOME_WRITING;
  return sharedOut(passages, arcs).flatMap((own, index) => {
    let { from } = arcs[index]!;
    return own.flatMap((passage, place) => {
      const turn = (arcs[index]!.turn * weightOf(passage)) / weigh(own);
      const signs = writtenAt(dome, ring, passage, { from, turn }, heights[place % heights.length]!);
      from -= turn;
      return signs;
    });
  });
}

export function writeOnDome(shape: CaveShape): readonly WallSign[] {
  const dome = domeOf(shape);
  let first = 0;
  return DOME_WRITING.rings.flatMap((ring) => {
    const passages = DOME_PASSAGES.slice(first, first + ring.passages);
    first += ring.passages;
    return writtenInRing(shape, dome, ring, passages);
  });
}
