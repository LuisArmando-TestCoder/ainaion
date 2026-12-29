/** @central The pieces a room of the hotel is furnished with: chair, table, shelf, bed, plant, pillar, candle, lantern and chandelier, each a component of its own with its sizes in one table. A piece says what is drawn of it, what a body meets of it, what light it gives, and which place it takes up, so that no two pieces can ever stand in one another unseen. */
import { type Block, block, type HotelSpot } from './hotel-measures.ts';
import type { HotelPaint } from './hotel-paints.ts';
import type { Solid } from './hotel-shell.ts';

export const HOTEL_PIECES = {
  chair: { leg: 0.045, spread: 0.17, seat: [0.44, 0.42], sits: [0.44, 0.49], back: 1.05, rails: [0.62, 0.78, 0.94] },
  table: { leg: 0.08, inset: 0.09, frame: [0.64, 0.72], top: 0.77 },
  bench: { leg: 0.07, frame: 0.42, top: 0.47 },
  shelf: { pitch: 0.36, crown: 0.07, lip: 0.05 },
  bed: { long: 2, wide: 1.02, post: 0.07, tall: 2.25 },
  pillar: { body: 0.26 },
  plant: { body: 0.18 },
  chandelier: { candles: 8, bar: 0.04 },
} as const;

export interface Turned {
  readonly at: HotelSpot;
  readonly paint: HotelPaint;
  readonly outline: readonly (readonly [radius: number, up: number])[];
}

export interface Lamp {
  readonly at: HotelSpot;
  readonly power: number;
}

export interface Stand extends Block {
  readonly name: string;
}

export interface Furnished {
  readonly blocks: readonly (Solid & { readonly paint: HotelPaint })[];
  readonly turned: readonly Turned[];
  readonly lamps: readonly Lamp[];
  readonly bodies: readonly Block[];
  readonly stands: readonly Stand[];
}

export type Reach = readonly [number, number];
export type Furnishing = Partial<Furnished>;
export type Placed = (ahead: Reach, up: Reach, aside: Reach, paint: HotelPaint, manner?: 'solid' | 'soft' | 'shades') => Furnished['blocks'][number];

export const together = (parts: readonly Furnishing[]): Furnished => ({
  blocks: parts.flatMap(({ blocks = [] }) => blocks),
  turned: parts.flatMap(({ turned = [] }) => turned),
  lamps: parts.flatMap(({ lamps = [] }) => lamps),
  bodies: parts.flatMap(({ bodies = [] }) => bodies),
  stands: parts.flatMap(({ stands = [] }) => stands),
});

const boxOf = ({ at, outline }: Turned): Block => {
  const wide = Math.max(...outline.map(([radius]) => radius));
  const ups = outline.map(([, up]) => at[1] + up);
  return block([at[0] - wide, at[0] + wide], [Math.min(...ups), Math.max(...ups)], [at[2] - wide, at[2] + wide]);
};

const boundsOf = (boxes: readonly Block[]): Block => {
  const edge = (side: 'low' | 'high', pick: (...all: number[]) => number): HotelSpot => [0, 1, 2].map((axis) => pick(...boxes.map((box) => box[side][axis]!))) as unknown as HotelSpot;
  return { low: edge('low', Math.min), high: edge('high', Math.max) };
};

export function standing(name: string, ...parts: readonly Furnishing[]): Furnished {
  const whole = together(parts);
  return { ...whole, stands: [{ name, ...boundsOf([...whole.blocks, ...whole.turned.map(boxOf)]) }] };
}

export const placedIn = (floor: number, middle: number, way: 1 | -1): Placed => (ahead, up, aside, paint, manner = 'solid') => {
  const sides = [middle + way * aside[0], middle + way * aside[1]].sort((one, other) => one - other) as [number, number];
  return { ...block(ahead, [floor + up[0], floor + up[1]], sides), paint, isSoft: manner === 'soft', shades: manner === 'shades' };
};

export const around = (at: number, wide: number): Reach => [at - wide / 2, at + wide / 2];

const bodyAround = ([ahead, up, aside]: HotelSpot, half: number, tall: number): Block => block([ahead - half, ahead + half], [up, up + tall], [aside - half, aside + half]);

export const lantern = (at: HotelSpot, cord: number, power: number): Furnished => standing('lantern', {
  turned: [
    { at, paint: 'glow', outline: [[0.02, -0.11], [0.085, -0.07], [0.1, 0], [0.085, 0.07], [0.03, 0.11]] },
    { at, paint: 'brass', outline: [[0.105, 0.075], [0.11, 0.1], [0.05, 0.15], [0.008, 0.17], [0.006, cord]] },
    { at, paint: 'brass', outline: [[0.02, -0.15], [0.09, -0.12], [0.1, -0.09], [0.088, -0.07]] },
  ],
  lamps: [{ at, power }],
});

const candleParts = (at: HotelSpot): readonly Turned[] => [
  { at, paint: 'brass', outline: [[0.07, 0], [0.07, 0.015], [0.02, 0.03], [0.02, 0.08], [0.04, 0.09]] },
  { at, paint: 'linen', outline: [[0.022, 0.09], [0.02, 0.24], [0.004, 0.25]] },
  { at, paint: 'glow', outline: [[0.004, 0.255], [0.014, 0.275], [0.002, 0.32]] },
];

export const candle = (at: HotelSpot): Furnished => standing('candle', { turned: candleParts(at) });

export const plant = (at: HotelSpot, tall: number): Furnished => standing('plant', {
  turned: [
    { at, paint: 'pottery', outline: [[0.12, 0], [0.19, 0.18], [0.2, 0.3], [0.17, 0.34], [0.15, 0.31]] },
    ...[0, 1, 2].map((nth): Turned => ({ at: [at[0] + 0.05 * (nth - 1), at[1] + 0.3 + nth * tall * 0.2, at[2] + 0.04 * (1 - nth)], paint: 'leaf', outline: [[0.02, 0], [0.24 - nth * 0.05, tall * 0.16], [0.17 - nth * 0.04, tall * 0.3], [0.01, tall * 0.42]] })),
  ],
  bodies: [bodyAround(at, HOTEL_PIECES.plant.body, 0.3 + tall * 0.82)],
});

export const pillar = (ahead: number, aside: number, tall: number): Furnished => standing('pillar', {
  turned: [{ at: [ahead, 0, aside], paint: 'carved', outline: [[0.34, 0], [0.34, 0.12], [0.27, 0.2], [0.2, 0.32], [0.18, tall / 2], [0.17, tall - 0.4], [0.24, tall - 0.24], [0.33, tall - 0.12], [0.33, tall]] }],
  bodies: [bodyAround([ahead, 0, aside], HOTEL_PIECES.pillar.body, tall)],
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

export function shelf(place: Placed, ahead: Reach, aside: Reach, tall: number): Furnished {
  const { pitch, crown, lip } = HOTEL_PIECES.shelf;
  const boards = Math.floor(tall / pitch);
  const runsAside = aside[1] - aside[0] > ahead[1] - ahead[0];
  const inner = (reach: Reach): Reach => [reach[0] + 0.03, reach[1] - 0.03];
  return standing('shelf', { blocks: [
    place(ahead, [0, tall], aside, 'darkwood', 'shades'),
    place(runsAside ? [ahead[0] - 0.012, ahead[1] - lip] : inner(ahead), [0.05, boards * pitch - 0.02], runsAside ? inner(aside) : [aside[0] - 0.012, aside[1] - lip], 'books', 'soft'),
    place([ahead[0] - lip, ahead[1]], [tall, tall + crown], [aside[0] - lip, aside[1] + lip], 'wood', 'soft'),
  ] });
}

export function bed(place: Placed, head: number, wall: number): Furnished {
  const { long, wide, post, tall } = HOTEL_PIECES.bed;
  const foot = head - long;
  const across: Reach = [wall - wide, wall];
  const ends = [foot + 0.04, head - 0.04];
  const sides = [across[0] + 0.04, across[1] - 0.04];
  return standing('bed', { blocks: [
    ...ends.flatMap((ahead) => sides.map((aside) => place(around(ahead, post), [0, tall - 0.05], around(aside, post), 'darkwood', 'soft'))),
    place([foot, head], [0.18, 0.4], across, 'wood'),
    place([foot + 0.05, head - 0.05], [0.4, 0.6], [across[0] + 0.03, across[1] - 0.03], 'linen', 'shades'),
    place([foot + 0.03, head - 0.62], [0.42, 0.64], [across[0] + 0.01, across[1] - 0.01], 'quilt', 'soft'),
    place([head - 0.5, head - 0.12], [0.6, 0.72], [across[0] + 0.14, across[1] - 0.14], 'linen', 'soft'),
    place([head - 0.06, head], [0.4, 1.25], across, 'wood', 'soft'),
    ...ends.map((ahead) => place(around(ahead, 0.06), [tall - 0.11, tall - 0.03], across, 'darkwood', 'soft')),
    ...sides.map((aside) => place([foot, head], [tall - 0.11, tall - 0.03], around(aside, 0.06), 'darkwood', 'soft')),
    place([foot + 0.02, head - 0.02], [tall - 0.03, tall], across, 'quilt', 'soft'),
  ] });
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
