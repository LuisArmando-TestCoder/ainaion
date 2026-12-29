/** @central Finds the guests of a hotel a place to drift in. A guest is as wide and as long as its body, and its place is a box of free air: wherever in the box its bell is, the whole body meets no wall, no step, no piece of furniture and no other guest's place. The place is the roomiest one near the height that suits the cell, found from the edges of what stands there, so a new room or a moved chair needs no word here. A cell too full for a guest gets a smaller one, and then none. */
import { type Block, block, type Cell, doMeet, grown } from '../burrow/index.ts';
import { diceOf } from '../dice.ts';
import { type Medusa, MEDUSA, MEDUSA_KINDS, type MedusaKindName } from '../medusa.ts';
import { hangsBelow } from '../medusa-visit.ts';
import { boxOfTurned } from './hotel-pieces.ts';
import type { Hotel } from './hotels.ts';

type Span = readonly [low: number, high: number];

export interface GuestsOfKind {
  readonly most: number;
  readonly share: number;
  readonly radius: Span;
  readonly bell: Span;
  readonly roams: number;
}

export const HOTEL_GUESTS = {
  ofKind: {
    hall: { most: 5, share: 1, radius: [0.3, 0.62], bell: [2.5, 6.6], roams: 4.2 },
    stairs: { most: 1, share: 1, radius: [0.16, 0.3], bell: [4.6, 5.6], roams: 3 },
    room: { most: 2, share: 1, radius: [0.12, 0.27], bell: [1.75, 2.3], roams: 2.4 },
    hallway: { most: 1, share: 0.2, radius: [0.12, 0.19], bell: [1.9, 2.2], roams: 8 },
  } satisfies Readonly<Record<Cell['kind'], GuestsOfKind>>,
  girth: 1.15,
  swings: 0.12,
  clear: 0.06,
  rises: 0.3,
  shrinks: 0.85,
  levels: 7,
  leastRoom: 0.24,
  offHeight: 0.8,
  beats: [3.4, 5.2],
} as const;

export interface HotelGuest {
  readonly cell: string;
  readonly medusa: Medusa;
  readonly drifts: Block;
  readonly own: number;
}

const G = HOTEL_GUESTS;
const DICE_SIDES = 0x1000000;
const SALT = 4127;
const KINDS = Object.keys(MEDUSA_KINDS) as readonly MedusaKindName[];

const between = ([low, high]: Span, share: number): number => low + (high - low) * share;

interface Extent {
  readonly aside: number;
  readonly below: number;
  readonly above: number;
}

function extentOf(medusa: Medusa): Extent {
  const { radius, kind } = medusa;
  const below = hangsBelow(medusa);
  return { aside: radius * G.girth + below * G.swings + G.clear, below: below + radius * MEDUSA.liftShare + G.clear, above: radius * (MEDUSA_KINDS[kind].tall + MEDUSA.liftShare) + G.clear };
}

export function sweptBy({ medusa, drifts: { low, high } }: Pick<HotelGuest, 'medusa' | 'drifts'>): Block {
  const { aside, below, above } = extentOf(medusa);
  return block([low[0] - aside, high[0] + aside], [low[1] - below, high[1] + above], [low[2] - aside, high[2] + aside]);
}

export function standsIn({ solids, furniture }: Pick<Hotel, 'solids' | 'furniture'>, cell: Cell): readonly Block[] {
  const { blocks, turned } = furniture.get(cell.name)!;
  const air = grown(cell, -G.clear);
  return [...solids, ...blocks, ...turned.map(boxOfTurned)].filter((each) => doMeet(each, air));
}

function gapsBetween(taken: readonly Span[], [from, to]: Span): readonly Span[] {
  const gaps: Span[] = [];
  let free = from;
  for (const [low, high] of taken) {
    if (low > free) gaps.push([free, Math.min(low, to)]);
    free = Math.max(free, high);
  }
  return free < to ? [...gaps, [free, to]] : gaps;
}

const metres = ([low, high]: Span): number => high - low;

function roomiest(blocked: readonly Block[], ahead: Span, aside: Span, roams: number): readonly [Span, Span] | undefined {
  const worth = (one: Span, other: Span): number => Math.min(roams, metres(one)) * Math.min(roams, metres(other));
  const inside = (edges: readonly number[]): readonly number[] => [...new Set(edges)].filter((at) => at >= ahead[0] && at <= ahead[1]);
  const starts = inside([ahead[0], ...blocked.map(({ high }) => high[0])]).toSorted((one, other) => one - other);
  const ends = inside([ahead[1], ...blocked.map(({ low }) => low[0])]).toSorted((one, other) => other - one);
  const inOrder = blocked.toSorted((one, other) => one.low[2] - other.low[2]);
  let best: readonly [Span, Span] | undefined;
  for (const from of starts) for (const to of ends) {
    if (to - from < G.leastRoom || (best && Math.min(roams, to - from) * roams <= worth(...best))) break;
    const taken = inOrder.filter(({ low, high }) => low[0] < to && high[0] > from).map(({ low, high }): Span => [low[2], high[2]]);
    for (const gap of gapsBetween(taken, aside)) if (metres(gap) >= G.leastRoom && (!best || worth([from, to], gap) > worth(...best))) best = [[from, to], gap];
  }
  return best;
}

function within(span: Span, roams: number, dice: number): Span {
  const spare = Math.max(0, metres(span) - roams);
  return [span[0] + spare * dice, span[1] - spare * (1 - dice)];
}

function placeFor(medusa: Medusa, cell: Cell, stands: readonly Block[], bell: number, roams: number, dice: () => number): Block | undefined {
  const { aside, below, above } = extentOf(medusa);
  const heights: Span = [cell.low[1] + below, cell.high[1] - above - G.rises];
  if (metres(heights) < 0) return undefined;
  const grownStands = stands.map(({ low, high }) => block([low[0] - aside, high[0] + aside], [low[1] - above, high[1] + below], [low[2] - aside, high[2] + aside]));
  const wide = (axis: 0 | 2): Span => [cell.low[axis] + aside, cell.high[axis] - aside];
  const places = Array.from({ length: G.levels }, (_, level) => {
    const up = between(heights, level / (G.levels - 1));
    const free = roomiest(grownStands.filter(({ low, high }) => low[1] < up + G.rises && high[1] > up), wide(0), wide(2), roams);
    return free && { up, free, worth: (Math.min(roams, metres(free[0])) * Math.min(roams, metres(free[1]))) / Math.exp(Math.abs(up - cell.low[1] - bell) / G.offHeight) };
  }).filter((place) => place !== undefined);
  const best = places.reduce<(typeof places)[number] | undefined>((most, place) => (most && most.worth >= place.worth ? most : place), undefined);
  return best && block(within(best.free[0], roams, dice()), [best.up, best.up + G.rises], within(best.free[1], roams, dice()));
}

function guestsIn(hotel: Hotel, cell: Cell): readonly HotelGuest[] {
  const { most, share, radius: [least, largest], bell, roams } = G.ofKind[cell.kind];
  const dice = diceOf(Math.floor(cell.dice * DICE_SIDES), SALT);
  if (dice() > share) return [];
  const guests: HotelGuest[] = [];
  const firstKind = Math.floor(dice() * KINDS.length);
  const stands = standsIn(hotel, cell);
  for (let nth = 0; nth < most; nth += 1) {
    const looks = { kind: KINDS[(firstKind + nth * 2) % KINDS.length]!, beatSeconds: between(G.beats, dice()), startsAt: dice(), lives: 'hotel' as const };
    const wished = between(bell, most === 1 ? dice() : nth / (most - 1));
    const taken = [...stands, ...guests.map(sweptBy)];
    for (let radius = between([least, largest], 0.5 + 0.5 * dice()); radius >= least; radius *= G.shrinks) {
      const medusa: Medusa = { ...looks, radius };
      const drifts = placeFor(medusa, cell, taken, wished, roams, dice);
      if (!drifts) continue;
      guests.push({ cell: cell.name, medusa, drifts, own: dice() });
      break;
    }
  }
  return guests;
}

export const guestsOf = (hotel: Hotel): readonly HotelGuest[] => hotel.cells.flatMap((cell) => guestsIn(hotel, cell));
