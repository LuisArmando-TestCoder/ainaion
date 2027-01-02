/** @central The stone, floors and stairs round the cells of a burrow. One list for each cell serves everybody: the picture shows its faces, and the feet and hands meet it, so nothing that can be seen can be walked through. A part without a paint of its own wears the finish of the cell that looks at it. */
import { type Block, block, type BurrowSpot, type Reach } from './block.ts';
import type { Burrow, Cell, Doorway } from './burrow.ts';

export type StonePaint = 'treads' | 'rail' | 'post';

export interface Stone extends Block {
  readonly paint?: StonePaint;
  readonly isSoft?: boolean;
  readonly climbs?: 1 | -1;
}

export interface StairMeasures {
  readonly steps: number;
  readonly tread: number;
  readonly landing: number;
  readonly gap: number;
  readonly thick: number;
  readonly rail: number;
}

const HAIR = 1e-6;
const cutsBetween = (from: number, to: number, holes: readonly Reach[]): readonly number[] => [...new Set([from, to, ...holes.flat().filter((at) => at > from && at < to)])].sort((one, other) => one - other);

export function walled(whole: Block, holes: readonly Block[], runs: 0 | 2): readonly Block[] {
  const through = runs === 0 ? 2 : 0;
  const own = holes.filter(({ low, high }) => [0, 1, 2].every((axis) => low[axis]! < whole.high[axis]! - HAIR && high[axis]! > whole.low[axis]! + HAIR));
  const along = cutsBetween(whole.low[runs], whole.high[runs], own.map(({ low, high }) => [low[runs], high[runs]]));
  return along.slice(1).flatMap((to, nth): readonly Block[] => {
    const from = along[nth]!;
    const open = own.filter(({ low, high }) => low[runs] < to - HAIR && high[runs] > from + HAIR).map(({ low, high }) => [low[1], high[1]] as const).sort(([one], [other]) => one - other);
    const rises = [...open.map(([low]) => low), whole.high[1]];
    return rises.flatMap((until, which): readonly Block[] => {
      const starts = which === 0 ? whole.low[1] : open[which - 1]![1];
      if (until - starts < HAIR) return [];
      const reach = (axis: 0 | 2): Reach => (axis === runs ? [from, to] : [whole.low[through], whole.high[through]]);
      return [block(reach(0), [starts, until], reach(2))];
    });
  });
}

function shellOf({ low, high }: Cell, own: readonly Doorway[], wall: number): readonly Stone[] {
  const [ahead, up, aside] = [0, 1, 2].map((axis): Reach => [low[axis]!, high[axis]!]) as [Reach, Reach, Reach];
  const [wideAhead, wideAside] = [ahead, aside].map(([from, to]): Reach => [from - wall, to + wall]) as [Reach, Reach];
  return [
    block(wideAhead, [up[0] - wall, up[0]], wideAside),
    block(wideAhead, [up[1], up[1] + wall], wideAside),
    ...walled(block([ahead[0] - wall, ahead[0]], up, wideAside), own, 2),
    ...walled(block([ahead[1], ahead[1] + wall], up, wideAside), own, 2),
    ...walled(block(ahead, up, [aside[0] - wall, aside[0]]), own, 0),
    ...walled(block(ahead, up, [aside[1], aside[1] + wall]), own, 0),
  ];
}

export function liningOf({ low, high, through }: Doorway, wall: number): readonly Stone[] {
  const reach = (axis: 0 | 2, sides: Reach): Reach => (axis === through ? [low[axis], high[axis]] : sides);
  const along = through === 0 ? 2 : 0;
  const slab = (sides: Reach, up: Reach): Stone => block(reach(0, sides), up, reach(2, sides));
  const [from, to] = [low[along], high[along]];
  return [
    slab([from - wall, to + wall], [low[1] - wall, low[1]]),
    slab([from - wall, to + wall], [high[1], high[1] + wall]),
    slab([from - wall, from], [low[1], high[1]]),
    slab([to, to + wall], [low[1], high[1]]),
  ];
}

interface Flight {
  readonly climbs: 1 | -1;
  readonly from: number;
  readonly floor: number;
  readonly rises: number;
  readonly aside: Reach;
  readonly rail: number;
}

const BALUSTER = 0.035;

function flightsOf({ low, high }: Block, storey: number, { steps, tread, landing, gap }: StairMeasures): readonly Flight[] {
  const middle = (low[2] + high[2]) / 2;
  const from = low[0] + landing;
  const rises = storey / (2 * steps);
  return [
    { climbs: 1, from, floor: low[1], rises, aside: [middle + gap, high[2]], rail: middle + gap - BALUSTER },
    { climbs: -1, from: from + steps * tread, floor: low[1] + storey / 2, rises, aside: [low[2], middle - gap], rail: middle - gap + BALUSTER },
  ];
}

export function flightsIn(cell: Block, storey: number, measures: StairMeasures): readonly Stone[] {
  const { steps, tread, landing, gap, thick, rail } = measures;
  const { low, high } = cell;
  const flights = flightsOf(cell, storey, measures);
  const climbed = flights.flatMap(({ climbs, from, floor, rises, aside, rail: along }) => Array.from({ length: steps }, (_, nth): readonly Stone[] => {
    const ends = [from + climbs * nth * tread, from + climbs * (nth + 1) * tread].sort((one, other) => one - other) as [number, number];
    const top = floor + (nth + 1) * rises;
    const at = (ends[0] + ends[1]) / 2;
    return [
      { ...block(ends, [Math.max(low[1], top - 2 * rises - 0.1), top], aside), paint: 'treads', climbs },
      { ...block([at - 0.025, at + 0.025], [top, top + rail], [along - 0.025, along + 0.025]), paint: 'post', isSoft: true },
    ];
  }).flat());
  const from = low[0] + landing;
  const top = low[1] + storey;
  return [
    ...climbed,
    { ...block([from + steps * tread, high[0]], [low[1] + storey / 2 - thick, low[1] + storey / 2], [low[2], high[2]]), paint: 'treads' },
    { ...block([low[0], from], [top - thick, top], [low[2], high[2]]), paint: 'treads' },
    ...railing([from - 0.08, from], top, [(low[2] + high[2]) / 2 + gap, high[2]], measures),
  ];
}

export interface Handrail {
  readonly from: BurrowSpot;
  readonly to: BurrowSpot;
  readonly stands: number;
}

export function handrailsIn(cell: Block, storey: number, measures: StairMeasures): readonly Handrail[] {
  const { steps, tread, rail } = measures;
  return flightsOf(cell, storey, measures).map(({ climbs, from, floor, rises, rail: along }) => {
    const before = tread / 4;
    const railAt = (walked: number): BurrowSpot => [from + climbs * walked, floor + rail + rises * (walked / tread + 0.5), along];
    return { from: railAt(-before), to: railAt(steps * tread + before), stands: rail };
  });
}

export function railing(ahead: Reach, floor: number, aside: Reach, { rail }: Pick<StairMeasures, 'rail'>): readonly Stone[] {
  const runs = aside[1] - aside[0] > ahead[1] - ahead[0] ? 2 : 0;
  const [from, to] = runs === 2 ? aside : ahead;
  const posts = Math.max(2, Math.round((to - from) / 0.28));
  const piece = (along: Reach, up: Reach, thin: number, paint: StonePaint, isSoft: boolean): Stone => {
    const slim = (reach: Reach): Reach => [(reach[0] + reach[1]) / 2 - thin, (reach[0] + reach[1]) / 2 + thin];
    return { ...(runs === 2 ? block(slim(ahead), up, along) : block(along, up, slim(aside))), paint, isSoft };
  };
  return [
    piece([from, to], [floor + rail, floor + rail + 0.1], 0.06, 'rail', false),
    piece([from, to], [floor + 0.08, floor + 0.16], 0.035, 'rail', false),
    ...Array.from({ length: posts + 1 }, (_, nth): Stone => {
      const at = from + 0.03 + (nth / posts) * (to - from - 0.06);
      return piece([at - 0.022, at + 0.022], [floor, floor + rail], 0.022, 'post', true);
    }),
  ];
}

const isBalcony = ({ through, low }: Doorway, { kind, level }: Cell, storey: number): boolean => kind === 'hall' && through === 0 && low[1] > level * storey + HAIR;

export interface BurrowStone {
  readonly ofCell: ReadonlyMap<string, readonly Stone[]>;
  readonly ofDoorway: ReadonlyMap<Doorway, readonly Stone[]>;
  readonly handrails: ReadonlyMap<string, readonly Handrail[]>;
}

export function stoneOf({ cells, doorways }: Burrow, { storey, wall }: { readonly storey: number; readonly wall: number }, measures: StairMeasures): BurrowStone {
  const balconies = doorways.filter((doorway) => cells.some((cell) => cell.name === doorway.from && isBalcony(doorway, cell, storey)));
  return {
    ofCell: new Map(cells.map((cell) => {
      const own = doorways.filter(({ from, to }) => from === cell.name || to === cell.name);
      return [cell.name, [...shellOf(cell, own, wall), ...(cell.kind === 'stairs' ? flightsIn(cell, storey, measures) : [])]];
    })),
    handrails: new Map(cells.filter(({ kind }) => kind === 'stairs').map((cell) => [cell.name, handrailsIn(cell, storey, measures)])),
    ofDoorway: new Map(doorways.map((doorway) => [doorway, [...liningOf(doorway, wall), ...(balconies.includes(doorway) ? railing([doorway.low[0], doorway.low[0] + 0.12], doorway.low[1], [doorway.low[2], doorway.high[2]], measures) : [])]])),
  };
}
