/** @central How a bridge of stone comes down on uneven ground. The land beside a gap rolls, so nothing here is laid at a level of its own: every stone asks what lies beneath it. Before each end broad treads lead from the deck to the lawn; no tread is higher than a stair may be, none lies under the grass, and they go on until the last one rests on the land. Under them, and under the first metres of the deck, solid stone reaches down below the lowest spot of the ground it covers. APPROACH holds the measures. */
import { type Bridge, deckAt } from './bridge-levels.ts';
import { type Flat, type Part, prism, rectangle } from './bridge-parts.ts';

export const APPROACH = {
  going: 0.6,
  rise: 0.17,
  lifts: 0.07,
  least: 4,
  most: 44,
  rests: 0.5,
  narrows: { from: 3, by: 0.24, to: 2 },
  fillsHollows: 9,
  buried: 0.9,
  paving: 0.3,
  probesEvery: 1,
  cheek: { half: 0.28, tall: 0.42, treads: 3, coping: 0.16, over: 0.06 },
  abutment: { long: 11, piece: 2.2 },
} as const;

export interface Tread {
  readonly front: number;
  readonly half: number;
  readonly level: number;
}

const FLAT_LAND = 0.12;

export const landUnder = (bridge: Bridge, front: number, side: number): number => bridge.landAt?.(front, side) ?? deckAt(bridge, (Math.sign(front) * bridge.long) / 2) - FLAT_LAND;

export function landWithin(bridge: Bridge, plan: readonly Flat[]): readonly [lowest: number, highest: number] {
  const middle: Flat = [0, 1].map((axis) => plan.reduce((sum, corner) => sum + corner[axis]!, 0) / plan.length) as unknown as Flat;
  const heights = plan.flatMap((from, index) => {
    const to = plan[(index + 1) % plan.length]!;
    const probes = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / APPROACH.probesEvery);
    return Array.from({ length: probes }, (_, probe) => landUnder(bridge, from[0] + ((to[0] - from[0]) * probe) / probes, from[1] + ((to[1] - from[1]) * probe) / probes));
  }).concat(landUnder(bridge, ...middle));
  return [Math.min(...heights), Math.max(...heights)];
}

const movedTo = (plan: readonly Flat[], front: number, side = 0): readonly Flat[] => plan.map(([x, z]): Flat => [front + x, side + z]);
const across = (front: number, long: number, half: number): readonly Flat[] => movedTo(rectangle(long / 2, half), front);

function halfAfter({ level: { half } }: Bridge, metres: number): number {
  const { from, by, to } = APPROACH.narrows;
  return Math.max(Math.min(half, to), half - by * Math.max(0, metres - from));
}

const highestOf = (levels: readonly number[], from: number, to: number): number => Math.max(...levels.slice(Math.max(0, from), to + 1));

export function approachOf(bridge: Bridge, end: number): readonly Tread[] {
  const { going, rise, lifts, least, most, rests, fillsHollows } = APPROACH;
  const brink = (end * bridge.long) / 2;
  const deck = deckAt(bridge, brink);
  const beds = Array.from({ length: most }, (_, index) => {
    const [front, half] = [brink + end * (index + 0.5) * going, halfAfter(bridge, index * going)];
    const [lowest, highest] = landWithin(bridge, across(front, going, half));
    return { front, half, lowest, needs: highest + lifts };
  });
  const climbs = beds.map((_, index) => beds.reduce((level, { needs }, other) => Math.max(level, needs - rise * Math.abs(other - index)), deck - rise * (index + 1)));
  const before = [...Array.from({ length: fillsHollows }, () => deck), ...climbs];
  const treads = beds.map(({ front, half }, index): Tread => ({ front, half, level: Math.min(highestOf(before, index, index + fillsHollows), highestOf(climbs, index, index + fillsHollows)) }));
  const last = treads.findIndex(({ level }, index) => index + 1 >= least && level - beds[index]!.lowest <= rests);
  return treads.slice(0, last < 0 ? most : last + 1);
}

export const approachLong = (bridge: Bridge, end: number): number => approachOf(bridge, end).length * APPROACH.going;

const footed = (bridge: Bridge, plan: readonly Flat[]): number => landWithin(bridge, plan)[0] - APPROACH.buried;

export function approachParts(bridge: Bridge, end: number): readonly Part[] {
  const { going, paving, cheek } = APPROACH;
  const treads = approachOf(bridge, end);
  const steps = treads.flatMap(({ front, half, level }): readonly Part[] => {
    const low = footed(bridge, across(front, going, half));
    return [
      prism({ at: [front, low, 0], plan: rectangle(going / 2, half), tall: level - paving - low, stone: 'ashlar', seen: 'whole' }),
      prism({ at: [front, level - paving, 0], plan: rectangle(going / 2, half), tall: paving, stone: 'paving', seen: 'whole' }),
    ];
  });
  const cheeks = Array.from({ length: Math.ceil(treads.length / cheek.treads) }, (_, index) => treads.slice(index * cheek.treads, (index + 1) * cheek.treads)).flatMap((run, index) => {
    const long = run.length * going;
    const front = (run[0]!.front + run.at(-1)!.front) / 2;
    const [near, far] = [index, index + 1].map((turn) => halfAfter(bridge, turn * cheek.treads * going)) as [number, number];
    const middle = (near + far) / 2;
    const lean = (end * (far - near)) / 2;
    const planOf = (half: number): readonly Flat[] => rectangle(long / 2, half).map(([x, z]): Flat => [x, z + (Math.sign(x) * lean)]);
    const top = Math.max(...run.map(({ level }) => level)) + cheek.tall;
    return [-1, 1].flatMap((side): readonly Part[] => {
      const facing = (plan: readonly Flat[]): readonly Flat[] => plan.map(([x, z]): Flat => [x, side * z]);
      const aside = side * (middle + cheek.half);
      const low = footed(bridge, movedTo(facing(planOf(cheek.half)), front, aside));
      return [
        prism({ at: [front, low, aside], plan: facing(planOf(cheek.half)), tall: top - low, stone: 'ashlar', seen: 'whole' }),
        prism({ at: [front, top, aside], plan: facing(planOf(cheek.half + cheek.over)), tall: cheek.coping, stone: 'dressed', seen: 'whole', showsUnder: true, bevel: 0.05 }),
      ];
    });
  });
  return [...steps, ...cheeks];
}

export function abutmentParts(bridge: Bridge, end: number, half: number, under: number): readonly Part[] {
  const { long, piece } = APPROACH.abutment;
  return Array.from({ length: Math.ceil(long / piece) }, (_, index) => {
    const front = end * (bridge.long / 2 - (index + 0.5) * piece);
    const top = Math.max(...[-1, 1].map((way) => deckAt(bridge, front + (way * piece) / 2))) - under;
    const low = Math.min(top - 1, footed(bridge, across(front, piece, half)));
    return prism({ at: [front, low, 0], plan: rectangle(piece / 2, half), tall: top - low, stone: 'bossed', seen: 'whole' });
  });
}
