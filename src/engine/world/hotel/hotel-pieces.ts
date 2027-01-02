/** @central The pieces a room of the hotel is furnished with: seats, tables, shelves, beds, plants, pillars, basins and lamps, each a component of its own with its sizes in one table, and the wonders that only one room has. A piece says what is drawn of it, what a body meets of it, what light it gives, and which place it takes up, so that no two pieces can ever stand in one another unseen. */
import type { Boulder, PlainLimb, Raised } from '../../mappings/geometry/index.ts';
import { around, type Block, block, boundsOf, type Cell, middleOf, type Reach } from '../burrow/index.ts';
import type { HotelSpot } from './hotel-measures.ts';
import type { HotelFinish, HotelPaint } from './hotel-paints.ts';

export const HOTEL_PIECES = {
  chair: { leg: 0.045, spread: 0.17, seat: [0.44, 0.42], sits: [0.44, 0.49], back: 1.05, rails: [0.62, 0.78, 0.94] },
  table: { leg: 0.08, inset: 0.09, frame: [0.64, 0.72], top: 0.77 },
  bench: { leg: 0.07, frame: 0.42, top: 0.47 },
  shelf: { pitch: 0.36, crown: 0.07, lip: 0.05 },
  bed: { long: 2.1, post: 0.07, tall: 2.25 },
  couch: { deep: 0.85, sits: 0.44, back: 1.02, arm: 0.1 },
  basin: { rim: 0.28, filled: 0.82 },
  hearth: { half: 0.71, mantel: 1.5, deep: 0.8, open: 0.49, embers: 0.24 },
  pillar: { body: 0.26 },
  plant: { body: 0.18, leavesPerMetre: 11, leaf: { long: [0.32, 0.2], wide: 0.46 }, from: 0.14, stem: 0.009, canes: [{ off: [0.03, 0.02], tall: 1 }, { off: [-0.045, 0.03], tall: 0.78 }, { off: [0.01, -0.05], tall: 0.56 }] },
  chandelier: { candles: 8, bar: 0.04 },
  lantern: { glass: { wide: 0.09, half: 0.09 }, sides: 12, bars: 6, bar: 0.006, rims: [{ wide: 0.102, up: -0.095 }, { wide: 0.108, up: 0.09 }], bulge: 0.112 },
} as const;

export interface Solid extends Block {
  readonly paint: HotelFinish;
  readonly isSoft?: boolean;
  readonly shades?: boolean;
}

export interface Turned {
  readonly at: HotelSpot;
  readonly paint: HotelPaint;
  readonly outline: readonly (readonly [radius: number, up: number])[];
  readonly sides?: number;
}

export type Grain = 'ahead' | 'up' | 'aside';

export interface RaisedPart extends Raised {
  readonly paint: HotelPaint;
  readonly own: number;
  readonly grain: Grain;
}

export interface RockPart extends Boulder {
  readonly paint: HotelPaint;
  readonly away: HotelSpot;
}

export interface Rod extends PlainLimb {
  readonly paint: HotelPaint;
  readonly sides: number;
}

export interface Sprout {
  readonly foot: HotelSpot;
  readonly turn: number;
  readonly rise: number;
  readonly droops: number;
  readonly long: number;
  readonly wide: number;
  readonly own: number;
}

export interface Lamp {
  readonly at: HotelSpot;
  readonly power: number;
  readonly isCaged?: boolean;
}

export interface Stand extends Block {
  readonly name: string;
}

export interface Furnished {
  readonly blocks: readonly Solid[];
  readonly turned: readonly Turned[];
  readonly raised: readonly RaisedPart[];
  readonly rocks: readonly RockPart[];
  readonly rods: readonly Rod[];
  readonly sprouts: readonly Sprout[];
  readonly lamps: readonly Lamp[];
  readonly bodies: readonly Block[];
  readonly stands: readonly Stand[];
}

export type Furnishing = Partial<Furnished>;
export type Placed = (ahead: Reach, up: Reach, aside: Reach, paint: HotelFinish, manner?: 'solid' | 'soft' | 'shades') => Solid;

export const together = (parts: readonly Furnishing[]): Furnished => ({
  blocks: parts.flatMap(({ blocks = [] }) => blocks),
  turned: parts.flatMap(({ turned = [] }) => turned),
  raised: parts.flatMap(({ raised = [] }) => raised),
  rocks: parts.flatMap(({ rocks = [] }) => rocks),
  rods: parts.flatMap(({ rods = [] }) => rods),
  sprouts: parts.flatMap(({ sprouts = [] }) => sprouts),
  lamps: parts.flatMap(({ lamps = [] }) => lamps),
  bodies: parts.flatMap(({ bodies = [] }) => bodies),
  stands: parts.flatMap(({ stands = [] }) => stands),
});

export const boxOfTurned = ({ at, outline }: Turned): Block => {
  const wide = Math.max(...outline.map(([radius]) => radius));
  const ups = outline.map(([, up]) => at[1] + up);
  return block([at[0] - wide, at[0] + wide], [Math.min(...ups), Math.max(...ups)], [at[2] - wide, at[2] + wide]);
};

export function standing(name: string, ...parts: readonly Furnishing[]): Furnished {
  const whole = together(parts);
  return { ...whole, stands: [{ name, ...boundsOf([...whole.blocks, ...whole.turned.map(boxOfTurned)]) }] };
}

export interface Room {
  readonly cell: Cell;
  readonly deep: number;
  readonly half: number;
  readonly tall: number;
  readonly place: Placed;
  readonly spot: (ahead: number, up: number, aside: number) => HotelSpot;
}

const sorted = (one: number, other: number): Reach => (one < other ? [one, other] : [other, one]);

export function roomIn(cell: Cell): Room {
  const { low, high, doorAt, dice } = cell;
  const [floor, middle, way] = [low[1], middleOf(cell, 2), cell.kind === 'room' && dice < 0.5 ? -1 : 1];
  const spot = (ahead: number, up: number, aside: number): HotelSpot => [doorAt === 'far' ? low[0] + ahead : high[0] - ahead, floor + up, middle + way * aside];
  return {
    cell,
    deep: high[0] - low[0],
    half: (high[2] - low[2]) / 2,
    tall: high[1] - floor,
    spot,
    place: (ahead, up, aside, paint, manner = 'solid') => {
      const [one, other] = [spot(ahead[0], up[0], aside[0]), spot(ahead[1], up[1], aside[1])];
      return { ...block(sorted(one[0], other[0]), [one[1], other[1]], sorted(one[2], other[2])), paint, isSoft: manner === 'soft', shades: manner === 'shades' };
    },
  };
}

const bodyAround = ([ahead, up, aside]: HotelSpot, half: number, tall: number): Block => block([ahead - half, ahead + half], [up, up + tall], [aside - half, aside + half]);

const cageBars = ([ahead, up, aside]: HotelSpot, paint: HotelPaint): readonly Rod[] => {
  const { bars, bar, rims, bulge } = HOTEL_PIECES.lantern;
  const [low, high] = rims;
  return Array.from({ length: bars }, (_, nth): Rod => {
    const turn = (nth / bars) * 2 * Math.PI;
    const at = (wide: number, over: number): HotelSpot => [ahead + wide * Math.cos(turn), up + over, aside + wide * Math.sin(turn)];
    return { paint, sides: 4, points: [at(low.wide, low.up), at(bulge, (low.up + high.up) / 2), at(high.wide, high.up)], girths: [bar, bar, bar] };
  });
};

export const lantern = (at: HotelSpot, cord: number, power: number, metal: HotelPaint = 'brass'): Furnished => {
  const { glass, sides } = HOTEL_PIECES.lantern;
  return standing('lantern', {
    turned: [
      { at, paint: 'glass', sides, outline: [[glass.wide, -glass.half], [glass.wide, glass.half]] },
      { at, paint: metal, sides, outline: [[0.114, 0.082], [0.118, 0.096], [0.09, 0.122], [0.052, 0.146], [0.034, 0.158], [0.046, 0.172], [0.012, 0.192], [0.006, cord]] },
      { at, paint: metal, sides, outline: [[0.012, -0.158], [0.05, -0.15], [0.096, -0.128], [0.11, -0.1], [0.098, -0.088], [0.02, -0.088]] },
    ],
    rods: cageBars(at, metal),
    lamps: [{ at, power, isCaged: true }],
  });
};

const candleParts = (at: HotelSpot): readonly Turned[] => [
  { at, paint: 'brass', outline: [[0.07, 0], [0.07, 0.015], [0.02, 0.03], [0.02, 0.08], [0.04, 0.09]] },
  { at, paint: 'linen', outline: [[0.022, 0.09], [0.02, 0.24], [0.004, 0.25]] },
  { at, paint: 'glow', outline: [[0.004, 0.255], [0.014, 0.275], [0.002, 0.32]] },
];

export const candle = (at: HotelSpot): Furnished => standing('candle', { turned: candleParts(at) });

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));

function sproutsOn(foot: HotelSpot, tall: number): readonly Sprout[] {
  const { leavesPerMetre, leaf, from } = HOTEL_PIECES.plant;
  const count = Math.round(tall * leavesPerMetre);
  const starts = foot[0] * 3.1 + foot[2] * 7.7;
  return Array.from({ length: count }, (_, nth) => {
    const share = nth / (count - 1);
    const own = Math.abs(Math.sin(nth * 78.233 + starts * 12.9898));
    const long = (leaf.long[0] + (leaf.long[1] - leaf.long[0]) * share) * (0.8 + 0.3 * own);
    return { foot: [foot[0], foot[1] + tall * (from + (1 - from) * share), foot[2]], turn: starts + nth * GOLDEN_TURN, rise: 0.35 + 0.95 * share ** 2 + 0.25 * own, droops: 1.15 - 0.6 * share, long, wide: long * leaf.wide, own };
  });
}

export const plant = (at: HotelSpot, tall: number): Furnished => {
  const earth = 0.31;
  const { stem } = HOTEL_PIECES.plant;
  const canes = HOTEL_PIECES.plant.canes.map(({ off, tall: share }) => ({ foot: [at[0] + off[0], at[1] + earth, at[2] + off[1]] as HotelSpot, tall: tall * 0.84 * share }));
  return standing('plant', {
    turned: [
      { at, paint: 'pottery', outline: [[0.12, 0], [0.19, 0.18], [0.2, 0.3], [0.17, 0.34], [0.15, earth]] },
      { at, paint: 'slate', outline: [[0.155, earth], [0.08, earth + 0.012], [0, earth + 0.016]] },
      ...canes.map(({ foot, tall: high }): Turned => ({ at: foot, paint: 'darkwood', outline: [[stem * 1.5, 0], [stem, high * 0.6], [0.003, high]] })),
    ],
    sprouts: canes.flatMap(({ foot, tall: high }) => sproutsOn(foot, high)),
    bodies: [bodyAround(at, HOTEL_PIECES.plant.body, 0.3 + tall * 0.82)],
  });
};

export const pillar = (at: HotelSpot, tall: number, paint: HotelPaint = 'carved'): Furnished => standing('pillar', {
  turned: [{ at, paint, outline: [[0.34, 0], [0.34, 0.12], [0.27, 0.2], [0.2, 0.32], [0.18, tall / 2], [0.17, tall - 0.4], [0.24, tall - 0.24], [0.33, tall - 0.12], [0.33, tall]] }],
  bodies: [bodyAround(at, HOTEL_PIECES.pillar.body, tall)],
});

export function chair(place: Placed, ahead: number, aside: number, backs: 1 | -1): Furnished {
  const { leg, spread, seat, sits, back, rails } = HOTEL_PIECES.chair;
  const behind = ahead + backs * (spread + 0.02);
  const pair = [-spread, spread];
  return standing('chair', { blocks: [
    ...pair.flatMap((one) => pair.map((other) => place(around(ahead + one, leg), [0, sits[0]], around(aside + other, leg), 'darkwood', 'soft'))),
    place(around(ahead, seat[0]), sits, around(aside, seat[1]), 'wood', 'shades'),
    ...pair.map((other) => place(around(behind, leg), [sits[1], back], around(aside + other, leg), 'darkwood', 'soft')),
    ...rails.map((up) => place(around(behind, 0.025), [up, up + 0.08], around(aside, 2 * spread), 'wood', 'soft')),
  ] });
}

export function table(place: Placed, ahead: number, aside: number, long: number, wide: number): Furnished {
  const { leg, inset, frame, top } = HOTEL_PIECES.table;
  return standing('table', { blocks: [
    ...[-1, 1].flatMap((one) => [-1, 1].map((other) => place(around(ahead + one * (long / 2 - inset), leg), [0, frame[1]], around(aside + other * (wide / 2 - inset), leg), 'darkwood', 'soft'))),
    place(around(ahead, long - 0.12), frame, around(aside, wide - 0.12), 'darkwood', 'soft'),
    place(around(ahead, long), [frame[1], top], around(aside, wide), 'wood', 'shades'),
  ] });
}

export function bench(place: Placed, ahead: Reach, aside: number): Furnished {
  const { leg, frame, top } = HOTEL_PIECES.bench;
  return standing('bench', { blocks: [
    place(ahead, [frame, top], around(aside, 0.32), 'wood', 'shades'),
    ...[ahead[0] + 0.2, (ahead[0] + ahead[1]) / 2, ahead[1] - 0.2].map((at) => place(around(at, leg), [0, frame], around(aside, 0.26), 'darkwood', 'soft')),
  ] });
}

export function shelf(place: Placed, ahead: Reach, aside: Reach, tall: number, isFacingOn: boolean): Furnished {
  const { pitch, crown, lip } = HOTEL_PIECES.shelf;
  const boards = Math.floor(tall / pitch);
  const runsAside = aside[1] - aside[0] > ahead[1] - ahead[0];
  const inner = (reach: Reach): Reach => [reach[0] + 0.03, reach[1] - 0.03];
  const before = (reach: Reach, isFacingOn: boolean): Reach => (isFacingOn ? [reach[1] - 0.05, reach[1] + 0.012] : [reach[0] - 0.012, reach[0] + 0.05]);
  const crowned = (reach: Reach): Reach => [reach[0] - lip, reach[1] + lip];
  return standing('shelf', { blocks: [
    place(ahead, [0, tall], aside, 'darkwood', 'shades'),
    place(runsAside ? before(ahead, isFacingOn) : inner(ahead), [0.05, boards * pitch - 0.02], runsAside ? inner(aside) : before(aside, isFacingOn), 'books', 'soft'),
    place(runsAside ? ahead : crowned(ahead), [tall, tall + crown], runsAside ? crowned(aside) : aside, 'wood', 'soft'),
  ] });
}

export function bed(place: Placed, head: number, wall: number, wide: number, { wood, quilt }: { readonly wood: HotelPaint; readonly quilt: HotelPaint }): Furnished {
  const { long, post, tall } = HOTEL_PIECES.bed;
  const foot = head - long;
  const across: Reach = [wall - wide, wall];
  const ends = [foot + 0.04, head - 0.04];
  const sides = [across[0] + 0.04, across[1] - 0.04];
  return standing('bed', { blocks: [
    ...ends.flatMap((ahead) => sides.map((aside) => place(around(ahead, post), [0, tall - 0.05], around(aside, post), wood, 'soft'))),
    place([foot, head], [0.18, 0.4], across, wood),
    place([foot + 0.05, head - 0.05], [0.4, 0.6], [across[0] + 0.03, across[1] - 0.03], 'linen', 'shades'),
    place([foot + 0.03, head - 0.62], [0.42, 0.64], [across[0] + 0.01, across[1] - 0.01], quilt, 'soft'),
    place([head - 0.5, head - 0.12], [0.6, 0.72], [across[0] + 0.14, across[1] - 0.14], 'linen', 'soft'),
    place([head - 0.06, head], [0.4, 1.25], across, wood, 'soft'),
    ...ends.map((ahead) => place(around(ahead, 0.06), [tall - 0.11, tall - 0.03], across, wood, 'soft')),
    ...sides.map((aside) => place([foot, head], [tall - 0.11, tall - 0.03], around(aside, 0.06), wood, 'soft')),
    place([foot + 0.02, head - 0.02], [tall - 0.03, tall], across, quilt, 'soft'),
  ] });
}

export function couch(place: Placed, ahead: number, aside: number, wide: number, backs: 1 | -1, paint: HotelPaint = 'velvet'): Furnished {
  const { deep, sits, back, arm } = HOTEL_PIECES.couch;
  const behind = ahead + backs * (deep / 2 - 0.09);
  return standing('couch', { blocks: [
    place(around(ahead, deep), [0.08, sits], around(aside, wide), paint, 'shades'),
    place(around(ahead, deep - 0.06), [0, 0.08], around(aside, wide - 0.06), 'darkwood', 'soft'),
    place(around(behind, 0.18), [sits, back], around(aside, wide), paint, 'soft'),
    ...[-1, 1].map((side) => place(around(ahead, deep), [sits, sits + 0.2], around(aside + side * (wide / 2 - 0.08), 0.16), paint, 'soft')),
    ...[-1, 1].map((side) => place(around(ahead - backs * (deep / 2 - 0.01), 0.04), [sits + 0.02, sits + 0.18], around(aside + side * (wide / 2 - 0.08), arm), 'gilt', 'soft')),
  ] });
}

export function basin(place: Placed, ahead: Reach, aside: Reach, tall: number, rim: HotelPaint): Furnished {
  const { rim: wide, filled } = HOTEL_PIECES.basin;
  return standing('basin', { blocks: [
    place([ahead[0], ahead[0] + wide], [0, tall], aside, rim, 'shades'),
    place([ahead[1] - wide, ahead[1]], [0, tall], aside, rim, 'shades'),
    place([ahead[0] + wide, ahead[1] - wide], [0, tall], [aside[0], aside[0] + wide], rim, 'shades'),
    place([ahead[0] + wide, ahead[1] - wide], [0, tall], [aside[1] - wide, aside[1]], rim, 'shades'),
    place([ahead[0] + wide, ahead[1] - wide], [0, tall * filled], [aside[0] + wide, aside[1] - wide], 'water'),
  ] });
}

const offWall = (wall: number) => (least: number, most: number): Reach => sorted(wall - Math.sign(wall) * least, wall - Math.sign(wall) * most);

export function hearth({ place, spot, tall }: Room, middle: number, wall: number, power: number, stone: HotelPaint = 'carved'): Furnished {
  const { half, mantel, deep, open, embers } = HOTEL_PIECES.hearth;
  const off = offWall(wall);
  return standing('hearth', {
    lamps: [{ at: spot(middle, 0.5, wall - Math.sign(wall) * (deep - 0.15)), power }],
    blocks: [
      ...[-1, 1].map((side) => place(around(middle + side * (half + open) / 2, half - open), [0, mantel], off(0, deep), stone, 'shades')),
      place(around(middle, 2 * half + 0.24), [mantel, mantel + 0.18], off(0, deep + 0.15), stone, 'shades'),
      place(around(middle, 2 * half - 0.24), [mantel + 0.18, tall], off(0, deep - 0.25), 'ashlar', 'soft'),
      place(around(middle, 2 * open), [0, mantel], off(0, 0.05), 'slate', 'soft'),
      place(around(middle, 2 * half + 0.4), [0, 0.06], off(deep, deep + 0.5), 'slate', 'soft'),
      ...[-0.25, 0, 0.22].map((side) => place(around(middle + side, 0.13), [0.1, 0.23], off(0.1, deep - 0.12), 'darkwood', 'soft')),
      place(around(middle, 0.72), [embers, 0.62], off(deep / 2 - 0.04, deep / 2 + 0.04), 'fire', 'soft'),
    ],
  });
}

export const frame = (place: Placed, ahead: Reach, up: Reach, wall: number, paint: HotelPaint, edge: HotelPaint = 'gilt'): Furnished => {
  const flat = offWall(wall);
  return standing('picture', { blocks: [
    place(ahead, up, flat(0, 0.03), edge, 'soft'),
    place([ahead[0] + 0.07, ahead[1] - 0.07], [up[0] + 0.07, up[1] - 0.07], flat(0.02, 0.04), paint, 'soft'),
  ] });
};

export const carpetOf = (place: Placed, ahead: Reach, aside: Reach): Solid => place(ahead, [0, 0.012], aside, 'rug', 'soft');

export function vase(at: HotelSpot, tall: number, paint: HotelPaint): Furnished {
  const wide = Math.min(1, 0.35 + tall);
  const outline: Turned['outline'] = [[0.1, 0], [0.13, 0.04], [0.24, tall * 0.4], [0.2, tall * 0.65], [0.08, tall * 0.85], [0.13, tall]];
  return standing('vase', { turned: [{ at, paint, outline: outline.map(([radius, up]) => [radius * wide, up]) }], bodies: [bodyAround(at, 0.17 * wide, tall)] });
}

export function chandelier([ahead, up, aside]: HotelSpot, wide: number, cord: number, power: number): Furnished {
  const { candles, bar } = HOTEL_PIECES.chandelier;
  const ring = Array.from({ length: candles }, (_, nth) => (nth / candles) * 2 * Math.PI);
  return standing('chandelier', {
    turned: [
      { at: [ahead, up, aside], paint: 'brass', outline: [[wide + 0.03, -0.02], [wide + 0.05, 0.02], [wide - 0.03, 0.04], [wide - 0.05, 0], [wide + 0.03, -0.02]] },
      { at: [ahead, up, aside], paint: 'brass', outline: [[0.02, -0.2], [0.1, -0.1], [0.05, 0.05], [0.02, 0.4], [0.01, cord]] },
      ...ring.flatMap((turn) => candleParts([ahead + wide * Math.cos(turn), up + 0.02, aside + wide * Math.sin(turn)])),
    ],
    blocks: [
      { ...block([ahead - wide, ahead + wide], [up - 0.01, up + 0.02], around(aside, bar)), paint: 'brass', isSoft: true },
      { ...block(around(ahead, bar), [up - 0.01, up + 0.02], [aside - wide, aside + wide]), paint: 'brass', isSoft: true },
    ],
    lamps: [{ at: [ahead, up + 0.25, aside], power }],
  });
}
