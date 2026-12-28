/** @central Packs the walls of the story dome with the story of the world. The wall is cut into panels like the segments of an orange, each as wide as a page one can read standing before it; the two over the ways in and out begin above the doors, and a row too narrow for the longest word stays empty. The text runs from one panel into the next, beginning at the right of the way in and ending over it, in the largest letters that let the whole story fit. Lines fill their panel from side to side at every height, though it narrows toward the crown. Over them a ring of great letters goes once round the dome. STORY_WRITING says how high it all reaches and how the panels lie. */
import { RING_MESSAGES, STORY_DOME, STORY_PASSAGES } from '../script/story-text.ts';
import { KNITTED, SIGNS } from '../script/lettering.ts';
import { brokenAt, textWidth, typeset } from '../script/typeset.ts';
import type { Spot } from './cave-plan.ts';
import { FULL_TURN, turned } from '../turns.ts';
import type { CaveShape } from './cave-shape.ts';
import type { WallSign } from './cave-writing.ts';
import { type Dome, domeOf, setOnDome, domeWallAt } from './dome-wall.ts';

export const STORY_WRITING = {
  from: 1.3,
  to: 36,
  overDoors: 8.4,
  doorway: 8,
  panels: 6,
  between: 1.1,
  letter: [0.3, 1.4],
  halvings: 14,
  readsAhead: 160,
  wordsLoosen: 3,
  ring: { from: 37.4, apart: 2.6 },
} as const;

const LONGEST_WORD = Math.max(...STORY_PASSAGES.flatMap((passage) => passage.split(' ')).map((word) => textWidth(KNITTED, word)));

interface Panel {
  readonly from: number;
  readonly turn: number;
  readonly foot: number;
}

interface Row {
  readonly panel: Panel;
  readonly along: number;
  readonly wide: number;
}

interface Line {
  readonly text: string;
  readonly passage: string;
  readonly fills: boolean;
}

const headingTo = (from: Spot, to: Spot): number => Math.atan2(to[0] - from[0], to[2] - from[2]);

export function storyPanels(shape: CaveShape, { place }: Dome): readonly Panel[] {
  const { doorway, panels, from: foot, overDoors } = STORY_WRITING;
  const { places } = shape.plan;
  const index = places.indexOf(place);
  const half = doorway / place.radius;
  const [wayIn, wayOut] = [headingTo(place.at, places[index - 1]!.at), headingTo(place.at, places[index + 1]!.at)];
  const over = (door: number): Panel => ({ from: door + half, turn: 2 * half, foot: overDoors });
  const between = (one: number, other: number): readonly Panel[] => {
    const turn = (turned(one - other) - 2 * half) / panels;
    return Array.from({ length: panels }, (_, step) => ({ from: one - half - step * turn, turn, foot }));
  };
  return [...between(wayIn, wayOut), over(wayOut), ...between(wayOut, wayIn), over(wayIn)];
}

function rowsOf(dome: Dome, panels: readonly Panel[], letter: number): readonly Row[] {
  const { to, between } = STORY_WRITING;
  const step = KNITTED.line * letter;
  return panels.flatMap((panel) =>
    Array.from({ length: Math.floor((to - letter - panel.foot) / step) + 1 }, (_, index): Row => {
      const along = to - letter - index * step;
      return { panel, along, wide: panel.turn * domeWallAt(dome, along + letter).radius - between };
    }).filter(({ wide }) => wide >= LONGEST_WORD * letter),
  );
}

function linesIn(rows: readonly Row[], letter: number): readonly Line[] | undefined {
  const lines: Line[] = [];
  for (const passage of STORY_PASSAGES) {
    let rest = passage;
    while (rest.length > 0) {
      const row = rows[lines.length];
      if (!row) return undefined;
      const text = brokenAt(KNITTED, rest.slice(0, STORY_WRITING.readsAhead), row.wide / letter)[0]!;
      rest = rest.slice(text.length).trimStart();
      lines.push({ text, passage, fills: rest.length > 0 });
    }
  }
  return lines;
}

function largestLetter(dome: Dome, panels: readonly Panel[]): number {
  const fits = (letter: number): boolean => linesIn(rowsOf(dome, panels, letter), letter) !== undefined;
  let [low, high] = STORY_WRITING.letter as readonly [number, number];
  if (!fits(low)) throw new Error('The dome has no room for the whole story');
  for (let halving = 0; halving < STORY_WRITING.halvings; halving++) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

function writtenOnRow(dome: Dome, { panel, along, wide }: Row, { text, passage, fills }: Line, letter: number): readonly WallSign[] {
  const { signs, width } = typeset(KNITTED, [text]);
  const { radius } = domeWallAt(dome, along);
  const loosened = [...text].slice(0, -1).reduce<readonly number[]>((sums, mark) => [...sums, sums.at(-1)! + (mark === ' ' ? STORY_WRITING.wordsLoosen : 1)], [0]);
  const spread = fills ? (wide / letter - width) / loosened.at(-1)! : 0;
  const starts = -(width + spread * loosened.at(-1)!) / 2;
  const loosenedOf = loosened.filter((_, index) => text[index] !== ' ');
  return signs.map(({ sign, x }, index): WallSign => {
    const metres = (starts + x + spread * loosenedOf[index]! + SIGNS[sign]!.width / 2) * letter;
    return setOnDome(dome, { sign, size: letter, phase: metres, message: passage }, along, panel.from - panel.turn / 2 - metres / radius);
  });
}

function writeRing(dome: Dome, opposite: number): readonly WallSign[] {
  const { from, apart } = STORY_WRITING.ring;
  const widths = RING_MESSAGES.map((message) => textWidth(KNITTED, message) + apart);
  const { radius } = domeWallAt(dome, from);
  const letter = (FULL_TURN * radius) / widths.reduce((sum, width) => sum + width, 0);
  const starts = widths.map((_, index) => widths.slice(0, index).reduce((sum, width) => sum + width, -widths[0]! / 2));
  return RING_MESSAGES.flatMap((message, index) =>
    typeset(KNITTED, [message]).signs.map(({ sign, x }): WallSign => {
      const metres = (starts[index]! + apart / 2 + x + SIGNS[sign]!.width / 2) * letter;
      return setOnDome(dome, { sign, size: letter, phase: metres, message }, from, opposite - metres / radius);
    }),
  );
}

export function writeStory(shape: CaveShape): readonly WallSign[] {
  const dome = domeOf(shape, STORY_DOME, STORY_WRITING.ring.from + 2);
  const panels = storyPanels(shape, dome);
  const letter = largestLetter(dome, panels);
  const rows = rowsOf(dome, panels, letter);
  const story = linesIn(rows, letter)!.flatMap((line, index) => writtenOnRow(dome, rows[index]!, line, letter));
  return [...story, ...writeRing(dome, panels[STORY_WRITING.panels]!.from - panels[STORY_WRITING.panels]!.turn / 2)];
}
