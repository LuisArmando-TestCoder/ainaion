/** @central The pieces a room of the hotel is furnished with: seats, tables, shelves, beds, plants, pillars, basins and lamps, each a component of its own with its sizes in one table, and the wonders that only one room has. A piece says what is drawn of it, what a body meets of it, what light it gives, and which place it takes up, so that no two pieces can ever stand in one another unseen. */
import type { Accepting, Hold } from '../../mappings/levels/index.ts';
import { type Boulder, curvedProfile, type PlainLimb, type Plate, postOutline, type Raised, type SheetAt } from '../../mappings/geometry/index.ts';
import { type Kindled } from '../../mappings/fire/index.ts';
import { around, type Block, block, boundsOf, type Cell, middleOf, type Reach } from '../burrow/index.ts';
import type { LaidThing } from '../laid-things.ts';
import { SHUT_SIZE } from '../cave/book-measures.ts';
import type { HotelSpot } from './hotel-measures.ts';
import type { HotelFinish, HotelPaint } from './hotel-paints.ts';
import { facing, laysOn, liesOn, type Looks, sitsOn, type Way } from './hotel-uses.ts';

export const HOTEL_PIECES = {
  chair: { leg: 0.045, spread: 0.17, seat: [0.44, 0.42], sits: [0.44, 0.49], back: 1.05, rails: [0.62, 0.78, 0.94] },
  table: { leg: 0.08, inset: 0.09, frame: [0.64, 0.72], top: 0.77 },
  bench: { leg: 0.07, frame: 0.42, top: 0.47 },
  shelf: { pitch: 0.36, crown: 0.07, lip: 0.05, board: 0.025, recess: 0.03, setsBack: 0.045 },
  bed: { long: 2.1, post: 0.07, tall: 2.25 },
  couch: { deep: 0.85, sits: 0.44, back: 1.02, foot: 0.09, base: 0.26, seat: 0.62, arm: { wide: 0.17, over: 0.13, roll: 0.088 }, camel: { girth: 0.06, falls: 0.08, steps: 12 } },
  basin: { rim: 0.28, filled: 0.82 },
  hearth: {
    half: 0.71, mantel: 1.85, deep: 0.8, open: 0.49,
    logs: [
      { ends: [[-0.37, 0.155, 0.28], [0.35, 0.16, 0.31]], girth: 0.068, burns: 0.95 },
      { ends: [[-0.32, 0.15, 0.5], [0.38, 0.145, 0.47]], girth: 0.074, burns: 0.8 },
      { ends: [[-0.28, 0.275, 0.42], [0.31, 0.285, 0.33]], girth: 0.057, burns: 1.1 },
      { ends: [[-0.16, 0.12, 0.62], [0.13, 0.35, 0.3]], girth: 0.044, burns: 0.7 },
    ],
    flamesInside: 0.84,
    coals: [[-0.2, 0.36], [0.03, 0.42], [0.24, 0.35]],
    irons: { aside: 0.27, up: 0.075, thick: 0.011, knob: 0.24 },
  },
  pillar: { body: 0.26, flutes: 16 },
  plant: { body: 0.18, leavesPerMetre: 11, leaf: { long: [0.32, 0.2], wide: 0.46 }, from: 0.14, stem: 0.009, canes: [{ off: [0.03, 0.02], tall: 1 }, { off: [-0.045, 0.03], tall: 0.78 }, { off: [0.01, -0.05], tall: 0.56 }] },
  vase: { mostNeck: 0.062 },
  chandelier: { candles: 8, bar: 0.011 },
  lantern: { glass: { wide: 0.09, half: 0.09 }, sides: 12, bars: 6, bar: 0.006, rims: [{ wide: 0.102, up: -0.095 }, { wide: 0.108, up: 0.09 }], bulge: 0.112 },
} as const;

export interface Solid extends Block {
  readonly paint: HotelFinish;
  readonly isSoft?: boolean;
  readonly shades?: boolean;
  readonly framed?: HotelPaint;
}

export interface Turned {
  readonly at: HotelSpot;
  readonly paint: HotelPaint;
  readonly outline: readonly (readonly [radius: number, up: number])[];
  readonly sides?: number;
  readonly flutes?: number;
  readonly hollow?: number;
  readonly isCut?: boolean;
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
  readonly isCut?: boolean;
  readonly staysAfar?: boolean;
}

export interface PlatePart extends Plate {
  readonly paint: HotelPaint;
}

export interface SheetPart {
  readonly paint: HotelPaint;
  readonly at: SheetAt;
  readonly behind: HotelSpot;
  readonly steps: readonly [across: number, down: number];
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

export interface SmallThing extends LaidThing {
  readonly piece: Furnished;
}

export interface Furnished {
  readonly blocks: readonly Solid[];
  readonly turned: readonly Turned[];
  readonly raised: readonly RaisedPart[];
  readonly rocks: readonly RockPart[];
  readonly rods: readonly Rod[];
  readonly plates: readonly PlatePart[];
  readonly sheets: readonly SheetPart[];
  readonly sprouts: readonly Sprout[];
  readonly lamps: readonly Lamp[];
  readonly flames: readonly Kindled[];
  readonly bodies: readonly Block[];
  readonly stands: readonly Stand[];
  readonly accepts: readonly Accepting[];
  readonly laid: readonly SmallThing[];
}

export type Furnishing = Partial<Furnished>;
export type Placed = (ahead: Reach, up: Reach, aside: Reach, paint: HotelFinish, manner?: 'solid' | 'soft' | 'shades') => Solid;

export const together = (parts: readonly Furnishing[]): Furnished => ({
  blocks: parts.flatMap(({ blocks = [] }) => blocks),
  turned: parts.flatMap(({ turned = [] }) => turned),
  raised: parts.flatMap(({ raised = [] }) => raised),
  rocks: parts.flatMap(({ rocks = [] }) => rocks),
  rods: parts.flatMap(({ rods = [] }) => rods),
  plates: parts.flatMap(({ plates = [] }) => plates),
  sheets: parts.flatMap(({ sheets = [] }) => sheets),
  sprouts: parts.flatMap(({ sprouts = [] }) => sprouts),
  lamps: parts.flatMap(({ lamps = [] }) => lamps),
  flames: parts.flatMap(({ flames = [] }) => flames),
  bodies: parts.flatMap(({ bodies = [] }) => bodies),
  stands: parts.flatMap(({ stands = [] }) => stands),
  accepts: parts.flatMap(({ accepts = [] }) => accepts),
  laid: parts.flatMap(({ laid = [] }) => laid),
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

export const standingIn = (name: string, { low, high }: Block, ...parts: readonly Furnishing[]): Furnished => ({ ...together(parts), stands: [{ name, low, high }] });

export const standsAt = ({ low, high }: Block): Pick<LaidThing, 'at' | 'turn' | 'footing'> => ({ at: [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2], turn: 0, footing: { out: [(high[0] - low[0]) / 2, (high[2] - low[2]) / 2] } });

export function carriable(piece: Furnished, hold: Hold, name = piece.stands[0]?.name): Furnished {
  const [stand] = piece.stands;
  if (!stand || name === undefined || piece.stands.length > 1) throw new Error(`Only a piece that stands alone can be taken up, and this has ${piece.stands.length} stands`);
  return { ...together([]), stands: piece.stands, laid: [{ ...standsAt(stand), name, tall: stand.high[1] - stand.low[1], hold, flames: piece.flames, piece }] };
}

export interface Room {
  readonly cell: Cell;
  readonly deep: number;
  readonly half: number;
  readonly tall: number;
  readonly place: Placed;
  readonly spot: (ahead: number, up: number, aside: number) => HotelSpot;
}

export const sorted = (one: number, other: number): Reach => (one < other ? [one, other] : [other, one]);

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
  { at, paint: 'brass', sides: 10, outline: [[0.07, 0], [0.07, 0.015], [0.02, 0.03], [0.02, 0.08], [0.04, 0.09]] },
  { at, paint: 'linen', sides: 8, outline: [[0.022, 0.09], [0.02, 0.24], [0.004, 0.25]] },
  { at, paint: 'charred', sides: 4, outline: [[0.0016, 0.248], [0.0012, 0.262]] },
];

const candleFlame = ([ahead, up, aside]: HotelSpot): Kindled => ({ burns: 'candle', from: [ahead, up + 0.258, aside], to: [ahead, up + 0.264, aside], share: 1 });

export const candle = (at: HotelSpot): Furnished => carriable(standing('candle', { turned: candleParts(at), flames: [candleFlame(at)] }), { by: 'stem', up: 0.16, radius: 0.021, kilograms: 0.6 });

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
      { at, paint: 'pottery', sides: 20, outline: [[0.19, 0], [0.215, 0.025], [0.2, 0.03], [0.14, 0.012], [0.125, 0.02], [0.17, 0.2], [0.182, 0.27], [0.205, 0.275], [0.21, 0.33], [0.2, 0.342], [0.178, 0.336], [0.165, earth]] },
      { at, paint: 'slate', outline: [[0.155, earth], [0.08, earth + 0.012], [0, earth + 0.016]] },
      ...canes.map(({ foot, tall: high }): Turned => ({ at: foot, paint: 'darkwood', outline: [[stem * 1.5, 0], [stem, high * 0.6], [0.003, high]] })),
    ],
    sprouts: canes.flatMap(({ foot, tall: high }) => sproutsOn(foot, high)),
    bodies: [bodyAround(at, HOTEL_PIECES.plant.body, 0.3 + tall * 0.82)],
  });
};

export const pillar = (at: HotelSpot, tall: number, paint: HotelPaint = 'carved'): Furnished => standing('pillar', {
  turned: [
    { at, paint, sides: 24, outline: curvedProfile([[0.34, 0], [0.34, 0.1], [0.3, 0.11], [0.325, 0.15], [0.3, 0.19], [0.25, 0.2], [0.265, 0.235], [0.25, 0.27], [0.205, 0.3]], 2) },
    { at, paint, flutes: HOTEL_PIECES.pillar.flutes, outline: [[0.19, 0.3], [0.19, 0.36], [0.186, tall * 0.45], [0.166, tall - 0.46], [0.166, tall - 0.4]] },
    { at, paint, sides: 24, outline: curvedProfile([[0.17, tall - 0.4], [0.195, tall - 0.385], [0.17, tall - 0.37], [0.18, tall - 0.3], [0.26, tall - 0.16], [0.33, tall - 0.13], [0.33, tall]], 2) },
  ],
  bodies: [bodyAround(at, HOTEL_PIECES.pillar.body, tall)],
});

const legOf = (ahead: number, aside: number, wide: number, up: Reach, place: Placed, paint: HotelPaint): Turned => {
  const { low, high } = place(around(ahead, wide), up, around(aside, wide), paint);
  return { at: [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2], paint, sides: 10, outline: postOutline(high[1] - low[1], wide / 2) };
};

export function chair(room: Placed, ahead: number, aside: number, looks: Looks): Furnished {
  const { leg, spread, seat, sits, back, rails } = HOTEL_PIECES.chair;
  const place = facing(room, ahead, aside, looks);
  const behind = -spread - 0.02;
  const pair = [-spread, spread];
  return standing('chair', {
    turned: pair.flatMap((one) => pair.map((other) => legOf(one, other, leg, [0, sits[0]], place, 'darkwood'))),
    blocks: [
      place(around(0, seat[0]), sits, around(0, seat[1]), 'wood', 'shades'),
      ...pair.map((other) => place(around(behind, leg), [sits[1], back], around(other, leg), 'darkwood', 'soft')),
      ...rails.map((up) => place(around(behind, 0.025), [up, up + 0.08], around(0, 2 * spread), 'wood', 'soft')),
    ],
    accepts: [sitsOn(place, { ahead: [behind, seat[0] / 2], aside: around(0, seat[1]), tall: sits[1], on: 'hard' })],
  });
}

export function table(place: Placed, ahead: number, aside: number, long: number, wide: number): Furnished {
  const { leg, inset, frame, top } = HOTEL_PIECES.table;
  return standing('table', { bodies: [place(around(ahead, long), [0, top], around(aside, wide), 'wood')], turned: [-1, 1].flatMap((one) => [-1, 1].map((other) => legOf(ahead + one * (long / 2 - inset), aside + other * (wide / 2 - inset), leg, [0, frame[1]], place, 'darkwood'))), blocks: [
    place(around(ahead, long - 0.12), frame, around(aside, wide - 0.12), 'darkwood', 'soft'),
    place(around(ahead, long), [frame[1], top], around(aside, wide), 'wood', 'shades'),
  ], accepts: [laysOn(place, { ahead: around(ahead, long), aside: around(aside, wide), tall: top })] });
}

export function bench(room: Placed, ahead: Reach, aside: number, looks: Way): Furnished {
  const { leg, frame, top } = HOTEL_PIECES.bench;
  const long = ahead[1] - ahead[0];
  const place = facing(room, (ahead[0] + ahead[1]) / 2, aside, [0, looks]);
  return standing('bench', {
    blocks: [
      place(around(0, 0.32), [frame, top], around(0, long), 'wood', 'shades'),
      ...[0.2 - long / 2, 0, long / 2 - 0.2].map((at) => place(around(0, 0.26), [0, frame], around(at, leg), 'darkwood', 'soft')),
    ],
    accepts: [sitsOn(place, { ahead: around(0, 0.32), aside: around(0, long), tall: top, on: 'hard' })],
  });
}

export function shelf(place: Placed, ahead: Reach, aside: Reach, tall: number, isFacingOn: boolean, holds: 'books' | 'bottles' = 'books'): Furnished {
  const { pitch, crown, lip, board, recess, setsBack } = HOTEL_PIECES.shelf;
  const boards = Math.floor(tall / pitch);
  const runsAside = aside[1] - aside[0] > ahead[1] - ahead[0];
  const [deep, long] = runsAside ? [ahead, aside] : [aside, ahead];
  const from = (front: number, until: number): Reach => (isFacingOn ? [deep[1] - until, deep[1] - front] : [deep[0] + front, deep[0] + until]);
  const lay = (depth: Reach, up: Reach, along: Reach, paint: HotelFinish, manner: 'soft' | 'shades' = 'soft'): Solid => (runsAside ? place(depth, up, along, paint, manner) : place(along, up, depth, paint, manner));
  const whole = Math.max(deep[1] - deep[0], recess + board + (holds === 'books' ? SHUT_SIZE.deep + setsBack : 0));
  const inner: Reach = [long[0] + board, long[1] - board];
  return standing(holds === 'books' ? 'shelf' : 'shelf of bottles', {
    bodies: [lay(from(0, whole), [0, tall], long, 'darkwood')],
    blocks: [
      lay(from(whole - board, whole), [0, tall], long, 'darkwood', 'shades'),
      ...([[long[0], inner[0]], [inner[1], long[1]]] as const).map((end) => lay(from(0, whole), [0, tall], end, 'darkwood')),
      ...Array.from({ length: boards + 1 }, (_, nth) => lay(from(board / 2, whole - board), [nth * pitch, nth * pitch + board], inner, 'darkwood')),
      lay(from(recess, whole - board), [board, boards * pitch], inner, holds),
      lay(from(-lip, whole), [tall, tall + crown], [long[0] - lip, long[1] + lip], 'wood'),
    ],
  });
}

export function bed(place: Placed, head: number, wall: number, wide: number, { wood, quilt }: { readonly wood: HotelPaint; readonly quilt: HotelPaint }): Furnished {
  const { long, post, tall } = HOTEL_PIECES.bed;
  const foot = head - long;
  const across: Reach = [wall - wide, wall];
  const ends = [foot + 0.04, head - 0.04];
  const sides = [across[0] + 0.04, across[1] - 0.04];
  const middle = (across[0] + across[1]) / 2;
  const pillows: readonly Reach[] = wide > 1.2 ? [[across[0] + 0.08, middle - 0.02], [middle + 0.02, across[1] - 0.08]] : [[across[0] + 0.1, across[1] - 0.1]];
  return standing('bed', { turned: ends.flatMap((ahead) => sides.map((aside) => legOf(ahead, aside, post, [0, tall - 0.05], place, wood))), blocks: [
    place([foot, head], [0.18, 0.4], across, wood),
    place([foot + 0.05, head - 0.05], [0.4, 0.6], [across[0] + 0.03, across[1] - 0.03], 'linen', 'shades'),
    place([foot + 0.03, head - 0.62], [0.42, 0.64], [across[0] + 0.01, across[1] - 0.01], quilt, 'soft'),
    ...pillows.map((aside) => place([head - 0.52, head - 0.1], [0.58, 0.73], aside, 'linen', 'soft')),
    { ...place([head - 0.06, head], [0.4, 1.25], across, quilt, 'soft'), framed: wood },
    ...ends.map((ahead) => place(around(ahead, 0.06), [tall - 0.11, tall - 0.03], across, wood, 'soft')),
    ...sides.map((aside) => place([foot, head], [tall - 0.11, tall - 0.03], around(aside, 0.06), wood, 'soft')),
    place([foot + 0.02, head - 0.02], [tall - 0.03, tall], across, quilt, 'soft'),
  ], accepts: [liesOn(place, { ahead: [foot + 0.05, head - 0.05], aside: across, tall: 0.63 })] });
}

export const spotBy = (place: Placed) => (ahead: number, up: number, aside: number): HotelSpot => place([ahead, ahead], [up, up], [aside, aside], 'wood').low;

export function couch(place: Placed, ahead: number, aside: number, wide: number, backs: 1 | -1, paint: HotelPaint = 'velvet'): Furnished {
  const { deep, sits, back, arm, foot, base, seat, camel } = HOTEL_PIECES.couch;
  const spot = spotBy(place);
  const smooth: HotelPaint = paint === 'velvet' ? 'plush' : paint;
  const [front, behind] = [ahead - (backs * deep) / 2, ahead + (backs * deep) / 2];
  const from = (near: number, until: number): Reach => sorted(behind - backs * near, behind - backs * until);
  const inner = wide - 2 * arm.wide;
  const seats = Math.max(1, Math.round(inner / seat));
  const sides = [-1, 1] as const;
  const armAt = (side: number): number => aside + side * (wide / 2 - arm.wide / 2);
  const armTop = sits + arm.over;
  const crown = Array.from({ length: camel.steps + 1 }, (_, nth): HotelSpot => {
    const share = (2 * nth) / camel.steps - 1;
    return spot(behind - backs * camel.girth, back - camel.girth - camel.falls * share ** 2, aside + (share * (wide - camel.girth)) / 2);
  });
  return standing('couch', {
    accepts: [sitsOn(place, { ahead: sorted(front, behind - backs * 0.2), aside: around(aside, inner), tall: sits, on: 'soft' }, backs === 1 ? -1 : 1)],
    bodies: [place(around(ahead, deep), [0, sits], around(aside, wide), paint)],
    turned: [front + backs * 0.07, behind - backs * 0.07].flatMap((at) => sides.map((side): Turned => ({ at: spot(at, 0, aside + side * (wide / 2 - 0.07)), paint: 'darkwood', sides: 10, outline: [[0.018, 0], [0.03, 0.02], [0.022, 0.045], [0.04, foot]] }))),
    rods: [
      ...sides.map((side): Rod => ({ paint: smooth, sides: 14, points: [spot(front - backs * 0.02, armTop, armAt(side)), spot(ahead, armTop + 0.01, armAt(side)), spot(behind - backs * 0.06, armTop + 0.03, armAt(side))], girths: [arm.roll, arm.roll, arm.roll * 0.9] })),
      ...sides.map((side): Rod => ({ paint: 'gilt', sides: 14, points: [spot(front - backs * 0.032, armTop, armAt(side)), spot(front - backs * 0.018, armTop, armAt(side))], girths: [0.032, 0.036] })),
      { paint: smooth, sides: 14, points: crown, girths: crown.map(() => camel.girth) },
      { paint: 'gilt', sides: 6, points: sides.map((side) => spot(front - backs * 0.002, base, aside + side * (wide / 2 - 0.03))), girths: [0.01, 0.01] },
    ],
    blocks: [
      place(around(ahead, deep), [foot, base], around(aside, wide), smooth, 'shades'),
      ...Array.from({ length: seats }, (_, nth) => place(sorted(front - backs * 0.01, behind - backs * 0.16), [base, sits], around(aside - inner / 2 + ((nth + 0.5) * inner) / seats, inner / seats - 0.006), smooth, 'soft')),
      place(from(0.02, 0.2), [base, back - camel.falls - camel.girth * 0.6], around(aside, wide - 0.04), paint, 'soft'),
      ...sides.map((side) => place(sorted(front, behind - backs * 0.05), [base, armTop], around(armAt(side), arm.wide - 0.03), smooth, 'soft')),
    ],
  });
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
  const { half, mantel, deep, open, logs, flamesInside, coals, irons } = HOTEL_PIECES.hearth;
  const off = offWall(wall);
  const inside = (along: number, up: number, out: number): HotelSpot => spot(middle + along, up, wall - Math.sign(wall) * out);
  return standing('hearth', {
    rods: [
      ...logs.map(({ ends: [one, other], girth }): Rod => ({ paint: 'charred', sides: 12, staysAfar: true, points: [inside(one[0], one[1], one[2]), inside((one[0] + other[0]) / 2, (one[1] + other[1]) / 2 + 0.008, (one[2] + other[2]) / 2), inside(other[0], other[1], other[2])], girths: [girth * 0.94, girth * 1.06, girth * 0.9] })),
      ...[-1, 1].map((side): Rod => ({ paint: 'iron', sides: 6, points: [inside(side * irons.aside, irons.up, 0.12), inside(side * irons.aside, irons.up, 0.66)], girths: [irons.thick, irons.thick] })),
    ],
    turned: [
      ...coals.map(([along, out]): Turned => ({ at: inside(along!, 0, out!), paint: 'charred', sides: 14, outline: [[0.2, 0], [0.17, 0.035], [0.11, 0.06], [0, 0.07]] })),
      ...[-1, 1].map((side): Turned => ({ at: inside(side * irons.aside, 0, 0.66), paint: 'brass', sides: 12, outline: curvedProfile([[0.04, 0], [0.016, 0.03], [0.014, irons.knob - 0.05], [0.026, irons.knob - 0.02], [0.03, irons.knob], [0.004, irons.knob + 0.035]], 2) })),
    ],
    flames: logs.map(({ ends: [one, other], girth, burns }) => ({ burns: 'hearth', share: burns, from: inside(one[0] * flamesInside, one[1] + girth * 0.6, one[2]), to: inside(other[0] * flamesInside, other[1] + girth * 0.6, other[2]) })),
    lamps: [{ at: spot(middle, 0.5, wall - Math.sign(wall) * (deep - 0.15)), power }],
    blocks: [
      ...[-1, 1].map((side) => place(around(middle + side * (half + open) / 2, half - open), [0, mantel], off(0, deep), stone, 'shades')),
      place(around(middle, 2 * half + 0.24), [mantel, mantel + 0.18], off(0, deep + 0.15), stone, 'shades'),
      place(around(middle, 2 * half - 0.24), [mantel + 0.18, tall], off(0, deep - 0.25), 'masonry', 'soft'),
      place(around(middle, 2 * open), [0, mantel], off(0, 0.05), 'slate', 'soft'),
      place(around(middle, 2 * half + 0.4), [0, 0.06], off(deep, deep + 0.5), 'slate', 'soft'),
    ],
  });
}

export const frame = (place: Placed, ahead: Reach, up: Reach, wall: number, paint: HotelFinish, edge: HotelPaint = 'gilt'): Furnished => {
  const flat = offWall(wall);
  return standing('picture', { blocks: [{ ...place(ahead, up, flat(0, 0.01), paint, 'soft'), framed: edge }] });
};

export const carpetOf = (place: Placed, ahead: Reach, aside: Reach): Solid => place(ahead, [0, 0.012], aside, 'rug', 'soft');

export function vase(at: HotelSpot, tall: number, paint: HotelPaint): Furnished {
  const wide = Math.min(1, 0.35 + tall);
  const neck = { up: tall * 0.85, radius: 0.08 * wide };
  const outline: Turned['outline'] = [[0.1, 0], [0.13, 0.04], [0.24, tall * 0.4], [0.2, tall * 0.65], [0.08, tall * 0.85], [0.13, tall]];
  const made = standing('vase', { turned: [{ at, paint, sides: 24, outline: curvedProfile(outline.map(([radius, up]) => [radius * wide, up]), 4) }], bodies: [bodyAround(at, 0.17 * wide, tall)] });
  return neck.radius > HOTEL_PIECES.vase.mostNeck ? made : carriable(made, { by: 'stem', ...neck, kilograms: 5 * tall });
}

export function chandelier([ahead, up, aside]: HotelSpot, wide: number, cord: number, power: number): Furnished {
  const { candles, bar } = HOTEL_PIECES.chandelier;
  const ring = Array.from({ length: candles }, (_, nth) => (nth / candles) * 2 * Math.PI);
  const candlesAt = ring.map((turn): HotelSpot => [ahead + wide * Math.cos(turn), up + 0.02, aside + wide * Math.sin(turn)]);
  return standing('chandelier', {
    turned: [
      { at: [ahead, up, aside], paint: 'brass', sides: 48, outline: [[wide + 0.03, -0.02], [wide + 0.05, 0.02], [wide - 0.03, 0.04], [wide - 0.05, 0], [wide + 0.03, -0.02]] },
      { at: [ahead, up, aside], paint: 'brass', outline: [...curvedProfile([[0.004, -0.24], [0.03, -0.215], [0.018, -0.18], [0.1, -0.1], [0.04, 0.02], [0.055, 0.1], [0.025, 0.16], [0.045, 0.3], [0.012, 0.4]], 2), [0.008, cord]] },
      ...candlesAt.flatMap(candleParts),
    ],
    rods: ring.map((turn): Rod => {
      const along = (share: number, over: number): HotelSpot => [ahead + share * wide * Math.cos(turn), up + over, aside + share * wide * Math.sin(turn)];
      return { paint: 'brass', sides: 6, points: [along(0.05, 0.02), along(0.25, -0.07), along(0.5, -0.05), along(0.75, 0.05), along(0.9, 0.05), along(1, 0.02)], girths: [1.3, 1, 1, 0.8, 0.8, 0.9].map((thick) => thick * bar) };
    }),
    flames: candlesAt.map(candleFlame),
    lamps: [{ at: [ahead, up + 0.25, aside], power }],
  });
}
