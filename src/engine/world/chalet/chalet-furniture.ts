/** @central What stands in a chalet, each thing a component of its own: made round its own middle, facing along x, with its sizes in FURNITURE, a body for the feet, and its own lamps and flames. A small thing that lies on a larger one belongs to it (`laden`), so a table is moved with its books. Nothing here knows the house: chalet-rooms.ts says where each thing goes. */
import type { Kindled } from '../../mappings/fire/index.ts';
import { type Hold, LEVEL_0, movedAccepting, SMALL_THING, takesSitter, takesSleeper, takesThings } from '../../mappings/levels/index.ts';
import { boxOf, type Range, type Spot } from './chalet-measures.ts';
import type { FinishName } from './chalet-finishes.ts';
import { around, block, type Cloth, cushion, type Lamp, leaf, movedThing, type PieceMade, rod, sizeOf, type Solid, thingSolids, turned, turnedBy } from './chalet-solids.ts';

export const FURNITURE = {
  sofa: { seat: 0.44, deep: 0.92, arm: 0.17, back: 0.86, armTall: 0.62 },
  armchair: { wide: 0.86, deep: 0.88 },
  table: { half: [0.62, 0.42], tall: 0.43 },
  dining: { radius: 0.58, tall: 0.75, seat: 0.46 },
  bed: { long: 2.12, wide: 1.72, tall: 0.62 },
  lampPower: { floor: 3.4, table: 2.6, bedside: 1.5, chandelier: 9, pendant: 3 },
} as const;

const F = FURNITURE;
const cloth = (at: Spot, turn: number, path: Cloth['path'], wide: number, finish: FinishName, folds = 0, deep = 0): Cloth => ({ shape: 'cloth', at, turn, path, wide, finish, folds, deep });
const moved = (solid: Solid, [x, y, z]: Spot, turn: number): Solid => {
  const at = turnedBy(solid.at, turn);
  return { ...solid, at: [at[0] + x, at[1] + y, at[2] + z], turn: (solid.turn ?? 0) + turn };
};
const lifted = <Held extends { readonly at: Spot }>(held: readonly Held[] | undefined, [x, y, z]: Spot, turn: number): readonly Held[] => (held ?? []).map((one) => {
  const at = turnedBy(one.at, turn);
  return { ...one, at: [at[0] + x, at[1] + y, at[2] + z] };
});
const carriedFlames = (flames: readonly Kindled[] = [], [x, y, z]: Spot, turn: number): readonly Kindled[] => {
  const carried = (spot: Spot): Spot => {
    const at = turnedBy(spot, turn);
    return [at[0] + x, at[1] + y, at[2] + z];
  };
  return flames.map((flame) => ({ ...flame, from: carried(flame.from), to: carried(flame.to) }));
};

type Laid = readonly [thing: PieceMade, at: Spot, turn?: number];

const fastened = (piece: PieceMade): PieceMade => ({ ...piece, things: [], solids: [...piece.solids, ...(piece.things ?? []).flatMap(thingSolids)] });
const ornament = ({ name, solids }: PieceMade): PieceMade => ({ name, solids });
const isTable = ({ accepts = [] }: PieceMade): boolean => accepts.some(({ takes }) => takes === SMALL_THING);
const isHeap = ({ solids }: PieceMade): boolean => solids.length === 0;

function laidOn(whole: PieceMade, [thing, at, turn = 0]: Laid, mayBeTaken: boolean): PieceMade {
  const { things = [], fast = [], accepts = [] } = whole;
  if (thing.hold && mayBeTaken) return { ...whole, things: [...things, { name: thing.name, at, turn, ...sizeOf(thing.solids), hold: thing.hold, solids: thing.solids }] };
  return {
    ...whole,
    solids: [...whole.solids, ...thing.solids.map((solid) => moved(solid, at, turn))],
    lamps: [...(whole.lamps ?? []), ...lifted<Lamp>(thing.lamps, at, turn)],
    flames: [...(whole.flames ?? []), ...carriedFlames(thing.flames, at, turn)],
    accepts: [...accepts, ...(thing.accepts ?? []).map((each) => movedAccepting(each, at, turn))],
    things: [...things, ...(thing.things ?? []).map((one) => movedThing(one, at, turn))],
    fast: isHeap(thing) ? fast : [...fast, { at, turn, footing: sizeOf(thing.solids).footing }],
  };
}

export function laden(piece: PieceMade, ...things: readonly Laid[]): PieceMade {
  const mayBeTaken = isTable(piece) || isHeap(piece);
  return things.reduce<PieceMade>((whole, [thing, ...lies]) => laidOn(whole, [mayBeTaken ? thing : fastened(thing), ...lies], mayBeTaken), piece);
}

const legs = (x: number, z: number, tall: number, finish: FinishName, thick = 0.028): readonly Solid[] => [-x, x].flatMap((front) => [-z, z].map((side) => turned([front, 0, side], finish, [[thick * 0.62, 0], [thick, tall * 0.35], [thick * 0.8, tall * 0.5], [thick * 1.25, tall * 0.8], [thick * 1.25, tall]])));

export function sofa(wide: number, seats: number, finish: FinishName, cushions: readonly (readonly [z: number, finish: FinishName])[] = []): PieceMade {
  const { seat, deep, arm, back, armTall } = F.sofa;
  const [half, inner] = [deep / 2, wide - 2 * arm];
  const seatWide = inner / seats;
  const seatZ = (nth: number): number => -inner / 2 + (nth + 0.5) * seatWide;
  return {
    name: 'sofa',
    solids: [
      ...legs(half - 0.09, wide / 2 - 0.09, 0.14, 'furniture', 0.026),
      cushion([0, 0.24, 0], [half - 0.03, 0.115, wide / 2 - 0.02], finish, { round: 0.05, puffs: 0.02 }),
      ...Array.from({ length: seats }, (_, nth) => cushion([0.07, seat - 0.055, seatZ(nth)], [half - 0.12, 0.085, seatWide / 2 - 0.004], finish, { round: 0.065, puffs: 0.16 })),
      ...Array.from({ length: seats }, (_, nth) => cushion([-half + 0.24, seat + 0.24, seatZ(nth)], [0.1, 0.23, seatWide / 2 - 0.006], finish, { round: 0.085, puffs: 0.3, leans: 0.2 })),
      cushion([-half + 0.09, back / 2 + 0.06, 0], [0.085, back / 2 - 0.06, wide / 2 - 0.03], finish, { round: 0.075, puffs: 0.04, leans: 0.06 }),
      ...[-1, 1].map((side) => cushion([0.01, armTall / 2 + 0.06, side * (wide / 2 - arm / 2)], [half - 0.02, armTall / 2 - 0.06, arm / 2 + 0.01], finish, { round: 0.085, puffs: 0.06 })),
      ...cushions.map(([z, worn], nth) => cushion([-half + 0.39, seat + 0.21, z], [0.075, 0.2, 0.21], worn, { round: 0.06, puffs: 0.7, leans: 0.36 + 0.08 * (nth % 2), turn: (nth % 2 === 0 ? 1 : -1) * 0.18 })),
    ],
    bodies: [boxOf([-half, half], [0, seat], [-wide / 2, wide / 2]), boxOf([-half, -half + 0.3], [seat, back], [-wide / 2, wide / 2]), ...[-1, 1].map((side) => boxOf([-half, half], [seat, armTall], around(side * (wide / 2 - arm / 2), arm)))],
    accepts: [takesSitter({ front: half - 0.03, back: -half + 0.34, tall: seat, half: inner / 2 })],
  };
}

export const throwOver = (wide: number, finish: FinishName): PieceMade => ({ name: 'throw', solids: [cloth([0, 0, 0], 0, [[-0.5, 0.3], [-0.5, 0.86], [-0.46, 0.93], [-0.36, 0.93], [-0.3, 0.86], [-0.2, 0.55], [-0.12, 0.485], [0.3, 0.49], [0.45, 0.47], [0.475, 0.4], [0.48, 0.2]], wide, finish, 3, 0.012)] });

export function armchair(finish: FinishName, over?: FinishName): PieceMade {
  const chair = sofa(F.armchair.wide, 1, finish);
  return { ...(over ? laden(chair, [throwOver(0.4, over), [0, 0.005, 0]]) : chair), name: 'armchair' };
}

export const footstool = (finish: FinishName): PieceMade => ({
  name: 'footstool',
  solids: [...legs(0.2, 0.2, 0.2, 'furniture', 0.024), block([-0.25, 0.25], [0.18, 0.24], [-0.25, 0.25], 'furniture', { round: 0.015 }), cushion([0, 0.31, 0], [0.26, 0.085, 0.26], finish, { round: 0.07, puffs: 0.25 })],
  bodies: [boxOf([-0.26, 0.26], [0, 0.39], [-0.26, 0.26])],
  accepts: [takesSitter({ front: 0.26, back: -0.26, tall: 0.39, half: 0.26 })],
});

const byTheStem = (up: number, radius: number, kilograms: number): Hold => ({ by: 'stem', up, radius, kilograms });
const byTheRim = (out: readonly [number, number], up: number, radius: number, kilograms: number, isRound = false): Hold => ({ by: 'rim', out, up, radius, kilograms, isRound });

export const book = (finish: FinishName, long = 0.25, wide = 0.18, thick = 0.035): PieceMade => ({
  name: 'book',
  hold: byTheRim([long / 2, wide / 2], thick / 2, thick / 2, 0.5),
  solids: [block([-long / 2, long / 2], [0, 0.004], [-wide / 2, wide / 2], finish), block([-long / 2, long / 2], [thick - 0.004, thick], [-wide / 2, wide / 2], finish), block([-long / 2, long / 2], [0, thick], [-wide / 2, -wide / 2 + 0.006], finish), block([-long / 2 + 0.006, long / 2 - 0.006], [0.004, thick - 0.004], [-wide / 2 + 0.006, wide / 2 - 0.006], 'paper', { runs: 0 })],
});

const pileOfBooks = (finishes: readonly FinishName[]): PieceMade => laden({ name: 'books', solids: [] }, ...finishes.map((finish, nth): Laid => [book(finish, 0.29 - nth * 0.025, 0.21 - nth * 0.015, 0.032 + 0.008 * (nth % 2)), [0, nth * 0.037, 0], 0.22 * Math.sin(nth * 2.4 + 0.5)]));

function flowerHead([x, y, z]: Spot, size: number, finish: FinishName, petals: number): readonly Solid[] {
  return [
    ...Array.from({ length: petals }, (_, nth) => {
      const turn = (nth / petals) * 2 * Math.PI;
      const up = 0.35 + 0.3 * (nth % 2);
      return leaf([x + Math.cos(turn) * size * 0.45, y + size * up * 0.5, z + Math.sin(turn) * size * 0.45], [size * 0.84, size * 0.54], finish, 'petal', turn, 0.5);
    }),
    turned([x, y + size * 0.1, z], finish, [[size * 0.12, 0], [size * 0.2, size * 0.18], [size * 0.12, size * 0.34], [size * 0.01, size * 0.38]]),
  ];
}

export function bouquet(stems: number, tall: number, finishes: readonly FinishName[], pot: FinishName = 'pottery'): PieceMade {
  const blooms = Array.from({ length: stems }, (_, nth) => {
    const turn = nth * 2.4;
    const out = 0.035 + 0.115 * Math.sqrt(nth / stems);
    const up = tall * (1 - 0.3 * (nth / stems));
    return { at: [Math.cos(turn) * out, 0.19 + up, Math.sin(turn) * out] as Spot, turn, finish: finishes[nth % finishes.length]! };
  });
  return {
    name: 'flowers',
    hold: byTheStem(0.185, 0.046, 1.1),
    solids: [
      turned([0, 0, 0], pot, [[0.045, 0], [0.075, 0.03], [0.092, 0.09], [0.075, 0.155], [0.045, 0.19], [0.056, 0.215], [0.046, 0.212], [0.035, 0.17]]),
      ...blooms.flatMap(({ at, turn, finish }) => [rod([[0, 0.16, 0], [at[0] * 0.4, 0.19 + (at[1] - 0.19) * 0.6, at[2] * 0.4], at], 0.0035, 'leaf'), ...flowerHead(at, 0.066, finish, 5), ...[0.35, 0.7].map((share, nth) => leaf([at[0] * share + Math.cos(turn + 1 + nth) * 0.05, 0.19 + (at[1] - 0.19) * share, at[2] * share + Math.sin(turn + 1 + nth) * 0.05], [0.104, 0.04], 'leaf', 'leaf', turn + 1 + nth, 0.55))]),
    ],
  };
}

export const candlestick = (tall: number, isLit = true): PieceMade => ({
  name: 'candlestick',
  solids: [
    turned([0, 0, 0], 'brass', [[0.05, 0], [0.052, 0.008], [0.02, 0.022], [0.011, 0.05], [0.018, tall * 0.4], [0.01, tall * 0.55], [0.014, tall * 0.85], [0.03, tall * 0.94], [0.03, tall]]),
    turned([0, tall - 0.01, 0], 'wax', [[0.0115, 0], [0.0115, 0.14], [0.009, 0.146], [0.001, 0.143]]),
    rod([[0, tall + 0.13, 0], [0.001, tall + 0.145, 0]], 0.0012, 'iron', 4),
  ],
  ...(!isLit && { hold: byTheStem(tall * 0.5, 0.018, 0.6) }),
  flames: isLit ? [{ burns: 'candle', from: [0, tall + 0.14, 0], to: [0.001, tall + 0.145, 0], share: 1 }] : [],
});

const shadeOf = (at: Spot, wide: number, top: number, tall: number): Solid => turned(at, 'shade', [[wide, 0], [top, tall], [top - 0.004, tall], [wide - 0.004, 0]]);

export const tableLamp = (power: number = F.lampPower.table, size = 1): PieceMade => ({
  name: 'table lamp',
  solids: [
    turned([0, 0, 0], 'hammered', ([[0.055, 0], [0.07, 0.012], [0.105, 0.07], [0.125, 0.14], [0.115, 0.21], [0.07, 0.275], [0.032, 0.31], [0.028, 0.34]] as const).map(([radius, up]) => [radius * size, up * size] as const)),
    rod([[0, 0.33 * size, 0], [0, 0.44 * size, 0]], 0.007, 'brass'),
    shadeOf([0, 0.37 * size, 0], 0.235 * size, 0.155 * size, 0.27 * size),
  ],
  lamps: [{ at: [0, 0.5 * size, 0], power, burns: 'at dusk' }],
});

export const floorLamp = (): PieceMade => ({
  name: 'floor lamp',
  solids: [
    turned([0, 0, 0], 'iron', [[0.15, 0], [0.15, 0.015], [0.03, 0.035], [0.012, 0.07]]),
    rod([[0, 0.05, 0], [0, 1.32, 0]], 0.011, 'iron'),
    turned([0, 0.7, 0], 'brass', [[0.012, 0], [0.024, 0.02], [0.012, 0.04]]),
    shadeOf([0, 1.25, 0], 0.24, 0.15, 0.29),
  ],
  bodies: [boxOf([-0.14, 0.14], [0, 1.5], [-0.14, 0.14])],
  lamps: [{ at: [0, 1.38, 0], power: F.lampPower.floor, burns: 'at dusk' }],
});

export function coffeeTable(): PieceMade {
  const { half: [x, z], tall } = F.table;
  const rim = 0.075;
  return laden({
    name: 'coffee table',
    solids: [
      ...[-x + 0.05, x - 0.05].flatMap((front) => [-z + 0.05, z - 0.05].map((side) => block(around(front, 0.07), [0, tall - 0.05], around(side, 0.07), 'furniture', { round: 0.012, runs: 1 }))),
      ...[-x + rim / 2, x - rim / 2].map((front) => block(around(front, rim), [tall - 0.05, tall], [-z, z], 'furniture', { round: 0.01, runs: 2 })),
      ...[-z + rim / 2, z - rim / 2].map((side) => block([-x + rim, x - rim], [tall - 0.05, tall], around(side, rim), 'furniture', { round: 0.01, runs: 0 })),
      block([-x + 0.06, x - 0.06], [0.13, 0.155], [-z + 0.06, z - 0.06], 'furniture', { round: 0.008, runs: 0 }),
    ],
    panes: [{ isInRoom: true, corners: [[-x + rim, tall - 0.008, -z + rim], [x - rim, tall - 0.008, -z + rim], [x - rim, tall - 0.008, z - rim], [-x + rim, tall - 0.008, z - rim]] }],
    bodies: [boxOf([-x, x], [0, tall], [-z, z])],
    accepts: [takesThings({ tall, half: z, deep: x })],
  },
  [fastened(pileOfBooks(['bookTan', 'paper', 'bookBlue', 'bookRed'])), [0.3, 0.155, 0.1]],
  [pileOfBooks(['bookGreen', 'bookTan']), [-0.33, tall, 0.2], 0.4],
  [bouquet(11, 0.24, ['petal', 'petal', 'leaf']), [0.02, tall, -0.04]],
  [candlestick(0.12), [-0.4, tall, -0.2]],
  [candlestick(0.08), [-0.29, tall, -0.24]]);
}

export const sideTable = (...things: readonly Laid[]): PieceMade => laden({
  name: 'side table',
  solids: [turned([0, 0, 0], 'furniture', [[0.17, 0], [0.17, 0.02], [0.05, 0.05], [0.028, 0.12], [0.04, 0.3], [0.026, 0.42], [0.06, 0.5], [0.24, 0.52], [0.25, 0.53], [0.25, 0.548], [0.24, 0.555], [0.002, 0.555]])],
  bodies: [boxOf([-0.24, 0.24], [0, 0.555], [-0.24, 0.24])],
  accepts: [takesThings({ tall: 0.555, half: 0.24, deep: 0.24, isRound: true })],
}, ...things);

export const rug = (long: number, wide: number, finish: FinishName, lies = 0.014): PieceMade => ({
  name: 'rug',
  solids: [
    block([-long / 2, long / 2], [0, lies], [-wide / 2, wide / 2], finish, { fits: true }),
    ...(finish === 'kilim' ? [-1, 1].flatMap((end) => Array.from({ length: Math.round(wide / 0.045) }, (_, nth) => rod([[end * long / 2, lies * 0.6, -wide / 2 + 0.02 + nth * 0.045], [end * (long / 2 + 0.07), 0.003, -wide / 2 + 0.02 + nth * 0.045 + 0.008 * Math.sin(nth * 2.1)]], 0.004, 'whiteLinen'))) : []),
  ],
});

export function chair(): PieceMade {
  const { seat } = F.dining;
  const half = 0.2;
  const back = (z: number): Solid => rod([[-half + 0.02, 0, z], [-half, seat, z], [-half - 0.08, seat + 0.5, z]], 0.019, 'furniture');
  return {
    name: 'chair',
    solids: [
      ...[-0.17, 0.17].flatMap((z) => [back(z), rod([[half - 0.01, 0, z], [half - 0.02, seat - 0.02, z * 0.95]], 0.018, 'furniture')]),
      block([-half, half], [seat - 0.03, seat], [-0.2, 0.2], 'furniture', { round: 0.014 }),
      cushion([0.01, seat + 0.02, 0], [0.18, 0.025, 0.18], 'redWeave', { round: 0.022, puffs: 0.3 }),
      ...[0.2, 0.3, 0.42].map((up, nth) => block([-half - 0.028 - up * 0.13, -half - 0.008 - up * 0.13], [seat + up, seat + up + (nth === 2 ? 0.075 : 0.045)], [-0.17, 0.17], 'furniture', { round: 0.008, runs: 2 })),
      ...[-0.17, 0.17].map((z) => rod([[-half + 0.01, 0.17, z], [half - 0.02, 0.17, z]], 0.01, 'furniture')),
    ],
    bodies: [boxOf([-half, half], [0, seat + 0.03], [-0.2, 0.2]), boxOf([-half - 0.1, -half + 0.02], [0, seat + 0.5], [-0.2, 0.2])],
    accepts: [takesSitter({ front: half, back: -half, tall: seat + 0.045, half: 0.2 })],
  };
}

const plate = (): PieceMade => ({ name: 'plate', hold: byTheRim([0.13, 0.13], 0.014, 0.008, 0.5, true), solids: [turned([0, 0, 0], 'pottery', [[0.07, 0], [0.075, 0.004], [0.13, 0.017], [0.13, 0.02], [0.078, 0.008], [0.001, 0.007]])] });
const goblet = (): PieceMade => ({ name: 'goblet', hold: byTheStem(0.06, 0.012, 0.3), solids: [turned([0, 0, 0], 'steel', [[0.032, 0], [0.03, 0.004], [0.006, 0.012], [0.006, 0.06], [0.028, 0.085], [0.036, 0.12], [0.03, 0.155], [0.028, 0.153], [0.03, 0.1]])] });
const bowlOf = (finish: FinishName, fruit?: FinishName): PieceMade => ({
  name: 'bowl',
  hold: byTheRim([0.15, 0.15], 0.085, 0.01, 0.7, true),
  solids: [
    turned([0, 0, 0], finish, [[0.06, 0], [0.065, 0.012], [0.12, 0.05], [0.15, 0.1], [0.143, 0.1], [0.11, 0.055], [0.001, 0.03]]),
    ...(fruit ? [[0, 0], [0.065, 0.02], [-0.05, 0.05], [-0.03, -0.065], [0.05, -0.055]].map(([x, z], nth) => cushion([x!, 0.085 + (nth === 0 ? 0.045 : 0), z!], [0.036, 0.034, 0.036], fruit, { round: 0.033, puffs: 0.05 })) : []),
  ],
});

export const chairsAbout = ([x, y, z]: Spot, seats: readonly number[]): readonly Laid[] => {
  const out = F.dining.radius + LEVEL_0.sits.stepsIn + 0.2;
  return seats.map((turn) => [chair(), [x + Math.cos(turn) * out, y, z + Math.sin(turn) * out], turn + Math.PI]);
};

export function diningTable(seats: readonly number[]): PieceMade {
  const { radius, tall } = F.dining;
  return laden({
    name: 'dining table',
    solids: [
      turned([0, 0, 0], 'furniture', [[0.3, 0], [0.31, 0.03], [0.1, 0.09], [0.065, 0.2], [0.09, 0.36], [0.06, 0.5], [0.11, 0.66], [0.3, tall - 0.05], [radius - 0.02, tall - 0.04], [radius, tall - 0.025], [radius, tall - 0.006], [radius - 0.01, tall], [0.001, tall]]),
    ],
    bodies: [boxOf([-radius, radius], [0, tall], [-radius, radius])],
    accepts: [takesThings({ tall, half: radius, deep: radius, isRound: true })],
  },
  ...seats.flatMap((turn): readonly Laid[] => [
    [plate(), [Math.cos(turn) * radius * 0.68, tall, Math.sin(turn) * radius * 0.68]],
    [goblet(), [Math.cos(turn + 0.55) * radius * 0.62, tall, Math.sin(turn + 0.55) * radius * 0.62]],
  ]),
  [bouquet(7, 0.2, ['redPetal', 'petal'], 'copper'), [0, tall, 0]]);
}

export const chandelier = (hangs: number, candles = 8, radius = 0.52): PieceMade => {
  const at = Array.from({ length: candles }, (_, nth) => (nth / candles) * 2 * Math.PI);
  const ring = Array.from({ length: 33 }, (_, nth): Spot => [Math.cos((nth / 32) * 2 * Math.PI) * radius, 0, Math.sin((nth / 32) * 2 * Math.PI) * radius]);
  return laden({
    name: 'chandelier',
    solids: [
      rod(ring, 0.017, 'iron'),
      ...[0, 1, 2, 3].map((nth) => rod([[Math.cos((nth / 4) * 2 * Math.PI) * radius, 0.01, Math.sin((nth / 4) * 2 * Math.PI) * radius], [0, 0.75, 0]], 0.008, 'iron')),
      rod([[0, 0.74, 0], [0, hangs, 0]], 0.009, 'iron'),
      turned([0, 0.7, 0], 'iron', [[0.01, 0], [0.04, 0.03], [0.04, 0.06], [0.01, 0.09]]),
    ],
    lamps: [{ at: [0, 0.18, 0], power: F.lampPower.chandelier, burns: 'at dusk' }],
  }, ...at.map((turn): Laid => [candlestick(0.05), [Math.cos(turn) * radius, 0.01, Math.sin(turn) * radius]]));
};

export const ovalMirror = (): PieceMade => ({
  name: 'mirror',
  solids: [
    turned([0, 0, 0], 'gold', [[0.31, 0], [0.36, 0.012], [0.375, 0.035], [0.35, 0.052], [0.33, 0.04], [0.315, 0.05], [0.295, 0.03], [0.29, 0.02]], { oval: 1.32, faces: 'front' }),
    turned([0, 0, 0], 'mirror', [[0.3, 0.018], [0.001, 0.019]], { oval: 1.32, faces: 'front' }),
    ...Array.from({ length: 28 }, (_, nth) => {
      const turn = (nth / 28) * 2 * Math.PI;
      const size = nth % 7 === 0 ? 0.075 : 0.04;
      return cushion([0.03, Math.cos(turn) * 0.385 * 1.32, Math.sin(turn) * 0.385], [0.018, size * 0.8, size * 0.8], 'gold', { round: 0.016, puffs: 0.5 });
    }),
  ],
});

export const framedPicture = (wide: number, tall: number): PieceMade => ({
  name: 'picture',
  solids: [
    block([0, 0.012], [-tall / 2, tall / 2], [-wide / 2, wide / 2], 'picture', { fits: true }),
    ...[-1, 1].map((side) => block([0, 0.035], [-tall / 2 - 0.05, tall / 2 + 0.05], around(side * (wide / 2 + 0.025), 0.06), 'gold', { round: 0.01, runs: 1 })),
    ...[-1, 1].map((side) => block([0, 0.035], around(side * (tall / 2 + 0.025), 0.06), [-wide / 2 - 0.05, wide / 2 + 0.05], 'gold', { round: 0.01, runs: 2 })),
  ],
});

export const curtain = (wide: number, tall: number): PieceMade => ({
  name: 'curtain',
  solids: [
    { shape: 'cloth', at: [0, 0, 0], path: Array.from({ length: 9 }, (_, nth) => [0, 0.02 + (nth / 8) * (tall - 0.06)] as const), wide, folds: Math.round(wide / 0.105), deep: 0.045, finish: 'curtain' },
    rod([[0, tall, -wide / 2 - 0.12], [0, tall, wide / 2 + 0.12]], 0.013, 'iron'),
    ...[-1, 1].map((side) => cushion([0, tall, side * (wide / 2 + 0.14)], [0.025, 0.025, 0.028], 'iron', { round: 0.022, puffs: 0.1 })),
    ...Array.from({ length: 7 }, (_, nth) => rod([[0, tall - 0.045, -wide / 2 + 0.03 + (nth * (wide - 0.06)) / 6], [0, tall + 0.016, -wide / 2 + 0.03 + (nth * (wide - 0.06)) / 6]], 0.006, 'iron')),
  ],
});

export const logBasket = (): PieceMade => ({
  name: 'log basket',
  solids: [
    turned([0, 0, 0], 'wicker', [[0.2, 0], [0.24, 0.1], [0.26, 0.24], [0.27, 0.32], [0.26, 0.33], [0.23, 0.2], [0.001, 0.04]]),
    ...([[0, 0.24, 0, 0.2], [0.1, 0.26, 0.05, -0.3], [-0.11, 0.27, -0.03, 0.5], [0.02, 0.35, 0.04, 1.2], [-0.05, 0.37, -0.06, 0.1]] as const).map(([x, y, z, turn]) => rod([[x - Math.cos(turn) * 0.2, y, z - Math.sin(turn) * 0.2], [x + Math.cos(turn) * 0.2, y + 0.03, z + Math.sin(turn) * 0.2]], 0.05, 'bark')),
  ],
  bodies: [boxOf([-0.24, 0.24], [0, 0.4], [-0.24, 0.24])],
});

const SPINES: readonly FinishName[] = ['bookRed', 'bookTan', 'bookBlue', 'bookGreen', 'leather', 'bookTan', 'bookRed', 'paper', 'bookBlue'];

const rowOfBooks = (long: number, tall: number, own: number): readonly Solid[] => {
  const row: Solid[] = [];
  let z = -long / 2;
  for (let nth = 0; nth < 200; nth++) {
    const dice = Math.abs(Math.sin((nth + 1) * 12.99 + own * 7.7) * 43758.5) % 1;
    const wide = 0.022 + 0.03 * dice;
    if (z + wide > long / 2) break;
    if ((nth + own) % 11 !== 10) row.push(block([-0.1, 0.075 - 0.03 * dice], [0, tall * (0.68 + 0.28 * ((dice * 7) % 1))], [z, z + wide - 0.002], SPINES[(nth * 5 + own) % SPINES.length]!, { runs: 1 }));
    z += wide * ((nth + own) % 11 === 10 ? 2.4 : 1);
  }
  return row;
};

export function bookcase(wide: number, tall: number, isDresser = false): PieceMade {
  const deep = isDresser ? 0.36 : 0.3;
  const shelves = Math.max(2, Math.round((tall - 0.12) / 0.38));
  const apart = (tall - 0.1) / shelves;
  const shelfAt = (nth: number): number => 0.07 + nth * apart;
  const board = { round: 0.006, runs: 2 } as const;
  const held = (nth: number): readonly Laid[] => (isDresser
    ? Array.from({ length: Math.floor(wide / 0.32) }, (_, place): Laid => {
        const z = -wide / 2 + 0.2 + place * 0.32;
        const kinds: readonly PieceMade[] = [bowlOf('pottery'), { name: 'plates', solids: [0, 1, 2, 3].flatMap((up) => plate().solids.map((solid) => ({ ...solid, at: [0, up * 0.011, 0] as Spot }))) }, bowlOf('copper'), goblet()];
        return [kinds[(place + nth * 3) % kinds.length]!, [0.02, shelfAt(nth) + 0.012, z]];
      })
    : [[{ name: 'row of books', solids: rowOfBooks(wide - 0.09, apart - 0.05, nth) }, [0.01, shelfAt(nth) + 0.012, 0]]]);
  return laden({
    name: isDresser ? 'dresser' : 'bookcase',
    solids: [
      ...[-1, 1].map((side) => block([-deep / 2, deep / 2], [0, tall], around(side * (wide / 2 - 0.015), 0.03), 'furniture', { round: 0.006, runs: 1 })),
      block([-deep / 2, -deep / 2 + 0.015], [0.05, tall], [-wide / 2 + 0.02, wide / 2 - 0.02], 'furniture', { runs: 1 }),
      ...Array.from({ length: shelves }, (_, nth) => block([-deep / 2, deep / 2 - 0.01], [shelfAt(nth) - 0.012, shelfAt(nth) + 0.012], [-wide / 2 + 0.03, wide / 2 - 0.03], 'furniture', board)),
      block([-deep / 2, deep / 2 + 0.02], [tall - 0.03, tall + 0.01], [-wide / 2 - 0.02, wide / 2 + 0.02], 'furniture', { round: 0.012, runs: 2 }),
    ],
    bodies: [boxOf([-deep / 2, deep / 2], [0, tall], [-wide / 2, wide / 2])],
  }, ...Array.from({ length: shelves }, (_, nth) => held(nth)).flat());
}

const pan = (radius: number): PieceMade => ({ name: 'pan', solids: [turned([0, 0, 0], 'copper', [[radius * 0.9, 0], [radius, 0.01], [radius, 0.09], [radius - 0.006, 0.09], [radius - 0.008, 0.012], [0.001, 0.01]]), rod([[radius, 0.075, 0], [radius + 0.2, 0.1, 0]], 0.009, 'iron')] });

export function kitchen(long: number): PieceMade {
  const [deep, tall] = [0.6, 0.9];
  const stove = 0.95;
  const [z0, z1] = [-long / 2, long / 2];
  const from = -stove / 2;
  const basin = (z1 - from) / 2;
  const counters = ([[z0, from], [-from, basin - 0.27], [basin + 0.27, z1]] as const).filter(([low, high]) => high - low > 0.3);
  const doors = ([[z0, from], [-from, z1]] as const).flatMap(([low, high]) => {
    const count = Math.max(1, Math.round((high - low) / 0.5));
    return Array.from({ length: count }, (_, nth): Range => [low + ((high - low) * nth) / count, low + ((high - low) * (nth + 1)) / count]);
  });
  return laden({
    name: 'kitchen',
    solids: [
      ...([[z0, from], [-from, z1]] as const).flatMap((z) => [block([-deep / 2, deep / 2 - 0.03], [0.08, tall - 0.045], z, 'furniture', { runs: 1 }), block([-deep / 2, deep / 2 - 0.08], [0, 0.08], z, 'darkTimber', { runs: 2 }), block([-deep / 2, deep / 2 + 0.02], [tall - 0.045, tall], z, 'counter', { round: 0.01 })]),
      ...doors.flatMap(([low, high]) => [
        ...[low + 0.045, high - 0.045].map((z) => block([deep / 2 - 0.03, deep / 2 - 0.008], [0.11, tall - 0.07], around(z, 0.07), 'furniture', { round: 0.006, runs: 1 })),
        ...[0.145, tall - 0.105].map((y) => block([deep / 2 - 0.03, deep / 2 - 0.008], around(y, 0.07), [low + 0.08, high - 0.08], 'furniture', { round: 0.006, runs: 2 })),
        turned([deep / 2 + 0.006, tall - 0.2, high - 0.045], 'brass', [[0.001, -0.014], [0.012, -0.009], [0.015, 0], [0.012, 0.009], [0.001, 0.014]]),
      ]),
      block([-deep / 2, deep / 2], [0.06, tall - 0.02], [from + 0.004, -from - 0.004], 'enamel', { round: 0.02 }),
      block([-deep / 2, deep / 2 + 0.01], [tall - 0.02, tall + 0.015], [from, -from], 'iron', { round: 0.012 }),
      ...[-0.23, 0.23].map((z) => block([deep / 2 - 0.005, deep / 2 + 0.012], [0.22, 0.7], around(z, 0.4), 'enamel', { round: 0.012 })),
      ...[-0.23, 0.23].map((z) => rod([[deep / 2 + 0.05, 0.74, z - 0.17], [deep / 2 + 0.05, 0.74, z + 0.17]], 0.01, 'brass')),
      ...[1.5, 1.86].flatMap((y) => [block([-deep / 2, -deep / 2 + 0.24], [y, y + 0.03], [-from + 0.1, z1], 'furniture', { round: 0.006, runs: 2 })]),
      block([-deep / 2, deep / 2 - 0.12], [1.66, 1.78], [from - 0.04, -from + 0.04], 'beam', { round: 0.015, runs: 2 }),
      rod([[-deep / 2 + 0.1, 1.55, z0 + 0.1], [-deep / 2 + 0.1, 1.55, from - 0.1]], 0.01, 'iron'),
      block([-deep / 2 + 0.1, deep / 2 - 0.12], [tall - 0.01, tall + 0.006], around((-from + z1) / 2, 0.5), 'copper', { round: 0.003 }),
      rod([[-deep / 2 + 0.07, tall, (-from + z1) / 2], [-deep / 2 + 0.07, tall + 0.28, (-from + z1) / 2], [-deep / 2 + 0.12, tall + 0.33, (-from + z1) / 2], [-deep / 2 + 0.2, tall + 0.32, (-from + z1) / 2], [-deep / 2 + 0.22, tall + 0.27, (-from + z1) / 2]], 0.011, 'brass'),
    ],
    bodies: [boxOf([-deep / 2, deep / 2], [0, tall], [z0, z1])],
    accepts: counters.map(([low, high]) => takesThings({ tall, half: (high - low) / 2, deep: deep / 2, at: [0, 0, (low + high) / 2] })),
    lamps: [{ at: [0.15, 1.6, 0], power: F.lampPower.pendant, burns: 'at dusk' }],
  },
  [pan(0.12), [-0.08, tall + 0.015, -0.2], 0.6],
  [{ name: 'kettle', solids: [turned([0, 0, 0], 'copper', [[0.1, 0], [0.12, 0.03], [0.115, 0.1], [0.06, 0.16], [0.015, 0.17], [0.018, 0.195], [0.002, 0.205]]), rod([[0.1, 0.07, 0], [0.17, 0.12, 0], [0.19, 0.16, 0]], 0.014, 'copper'), rod([[-0.08, 0.14, 0], [-0.07, 0.24, 0], [0.05, 0.25, 0], [0.07, 0.14, 0]], 0.008, 'iron')] }, [0.02, tall + 0.015, 0.22], 0.9],
  ...[0.18, 0.46, 0.74].flatMap((share, nth): readonly Laid[] => {
    const z = -from + 0.1 + (z1 + from - 0.1) * share;
    return [[ornament(bowlOf(nth === 1 ? 'copper' : 'pottery')), [-deep / 2 + 0.13, 1.53, z]], [ornament(nth === 1 ? bouquet(5, 0.12, ['leaf', 'petal']) : goblet()), [-deep / 2 + 0.13, 1.89, z]]];
  }),
  [bowlOf('pottery', 'redPetal'), [0.02, tall, z0 + 0.35]],
  [{ name: 'board', solids: [block([-0.13, 0.13], [0, 0.022], [-0.2, 0.2], 'paleWood', { round: 0.008 }), cushion([0, 0.065, 0.02], [0.06, 0.045, 0.13], 'bookTan', { round: 0.04, puffs: 0.3 })] }, [0.05, tall, from - 0.35]]);
}

export const bench = (long: number): PieceMade => ({
  name: 'bench',
  solids: [
    block([-0.18, 0.18], [0.42, 0.46], [-long / 2, long / 2], 'furniture', { round: 0.012, runs: 2 }),
    ...[-1, 1].map((side) => block([-0.15, 0.15], [0, 0.42], around(side * (long / 2 - 0.12), 0.05), 'furniture', { round: 0.01, runs: 1 })),
    cushion([0, 0.49, 0], [0.17, 0.035, long / 2 - 0.04], 'wool', { round: 0.03, puffs: 0.05 }),
    block([-0.2, -0.17], [1.55, 1.67], [-long / 2, long / 2], 'furniture', { round: 0.01, runs: 2 }),
    ...Array.from({ length: 5 }, (_, nth) => -long / 2 + 0.15 + (nth * (long - 0.3)) / 4).flatMap((z, nth) => [rod([[-0.17, 1.6, z], [-0.1, 1.59, z], [-0.08, 1.64, z]], 0.008, 'brass'), ...(nth % 2 === 0 ? [cushion([-0.1, 1.2, z], [0.06, 0.38, 0.17], nth === 2 ? 'wool' : 'quilt', { round: 0.055, puffs: 0.4 })] : [])]),
    ...[-0.16, -0.05].map((x, nth) => cushion([0.04, 0.06, -long / 4 + x * 1.2], [0.14, 0.055, 0.045], nth === 0 ? 'leather' : 'leather', { round: 0.04, puffs: 0.2 })),
  ],
  bodies: [boxOf([-0.18, 0.18], [0, 0.52], [-long / 2, long / 2])],
  accepts: [takesSitter({ front: 0.18, back: -0.17, tall: 0.52, half: long / 2 })],
});

export function bed(): PieceMade {
  const { long, wide, tall } = F.bed;
  const [x, z] = [long / 2, wide / 2];
  return {
    name: 'bed',
    solids: [
      ...[-1, 1].flatMap((side) => [block([-x, -x + 0.08], [0, 1.15], around(side * (z - 0.04), 0.09), 'furniture', { round: 0.02, runs: 1 }), block([x - 0.08, x], [0, 0.74], around(side * (z - 0.04), 0.09), 'furniture', { round: 0.02, runs: 1 }), block([-x + 0.06, x - 0.06], [0.2, 0.38], around(side * (z - 0.035), 0.045), 'furniture', { round: 0.01, runs: 0 })]),
      block([-x + 0.02, -x + 0.06], [0.3, 1.08], [-z + 0.06, z - 0.06], 'furniture', { round: 0.015, runs: 2 }),
      block([x - 0.06, x - 0.02], [0.25, 0.66], [-z + 0.06, z - 0.06], 'furniture', { round: 0.015, runs: 2 }),
      cushion([0, 0.42, 0], [x - 0.09, 0.13, z - 0.07], 'whiteLinen', { round: 0.09, puffs: 0.04 }),
      cushion([0.28, tall - 0.06, 0], [x - 0.36, 0.09, z - 0.02], 'whiteLinen', { round: 0.085, puffs: 0.16 }),
      ...[-0.42, 0.42].flatMap((side) => [cushion([-x + 0.35, tall + 0.1, side], [0.2, 0.075, 0.34], 'whiteLinen', { round: 0.07, puffs: 0.35, leans: -0.1 }), cushion([-x + 0.16, tall + 0.24, side], [0.055, 0.13, 0.22], side < 0 ? 'quilt' : 'redWeave', { round: 0.065, puffs: 0.6, leans: 0.25 })]),
      cloth([0.55, 0, 0], Math.PI / 2, [[-z - 0.03, 0.3], [-z - 0.04, 0.6], [-z + 0.05, 0.69], [0, 0.735], [z - 0.05, 0.69], [z + 0.04, 0.6], [z + 0.03, 0.3]], 0.75, 'fur', 2, 0.02),
    ],
    bodies: [boxOf([-x, x], [0, tall], [-z, z]), boxOf([-x, -x + 0.08], [0, 1.15], [-z, z])],
    accepts: [takesSleeper({ tall: tall + 0.03, half: z, deep: x })],
  };
}

export const nightstand = (): PieceMade => laden({
  name: 'nightstand',
  solids: [...legs(0.15, 0.15, 0.3, 'furniture', 0.022), block([-0.19, 0.19], [0.28, 0.52], [-0.19, 0.19], 'furniture', { round: 0.01, runs: 2 }), block([-0.21, 0.21], [0.52, 0.545], [-0.21, 0.21], 'furniture', { round: 0.01 }), block([0.185, 0.2], [0.32, 0.48], [-0.15, 0.15], 'furniture', { round: 0.006, runs: 2 }), rod([[0.2, 0.4, 0], [0.225, 0.4, 0]], 0.012, 'brass')],
  bodies: [boxOf([-0.2, 0.2], [0, 0.545], [-0.2, 0.2])],
  accepts: [takesThings({ tall: 0.545, half: 0.21, deep: 0.21 })],
}, [tableLamp(F.lampPower.bedside, 0.72), [-0.1, 0.545, 0]], [book('bookGreen', 0.18, 0.13, 0.025), [0.1, 0.545, 0.08], 1.87]);

export const chest = (): PieceMade => ({
  name: 'chest',
  solids: [
    block([-0.24, 0.24], [0.04, 0.4], [-0.55, 0.55], 'furniture', { round: 0.012, runs: 2 }),
    cushion([0, 0.42, 0], [0.26, 0.085, 0.57], 'furniture', { round: 0.08, puffs: 0.1 }),
    ...[-0.38, 0.38].map((z) => block([-0.265, 0.265], [0.03, 0.5], around(z, 0.05), 'iron', { round: 0.02 })),
    block([0.24, 0.27], [0.28, 0.42], around(0, 0.1), 'brass', { round: 0.01 }),
  ],
  bodies: [boxOf([-0.26, 0.26], [0, 0.5], [-0.57, 0.57])],
  accepts: [takesSitter({ front: 0.26, back: -0.26, tall: 0.5, half: 0.55 })],
});

export const washstand = (): PieceMade => laden({
  name: 'washstand',
  solids: [...legs(0.17, 0.45, 0.16, 'furniture', 0.026), block([-0.2, 0.2], [0.14, 0.76], [-0.52, 0.52], 'furniture', { round: 0.012, runs: 2 }), block([-0.22, 0.225], [0.76, 0.785], [-0.55, 0.55], 'counter', { round: 0.01 }), ...[0.24, 0.45, 0.65].flatMap((y) => [block([0.19, 0.212], around(y, 0.17), [-0.47, 0.47], 'furniture', { round: 0.008, runs: 2 }), ...[-0.25, 0.25].map((z) => rod([[0.22, y, z - 0.05], [0.24, y, z], [0.22, y, z + 0.05]], 0.007, 'brass'))])],
  bodies: [boxOf([-0.21, 0.21], [0, 0.785], [-0.54, 0.54])],
  accepts: [takesThings({ tall: 0.785, half: 0.55, deep: 0.22 })],
}, [bowlOf('pottery'), [0.02, 0.785, -0.2]], [bouquet(6, 0.13, ['petal', 'leaf']), [-0.02, 0.785, 0.3]]);

export const deckChair = (): PieceMade => ({
  name: 'deck chair',
  solids: [
    ...[-0.29, 0.29].flatMap((z) => [
      rod([[-0.62, 0.02, z], [0.5, 0.4, z]], 0.02, 'paleWood'), rod([[0.42, 0.02, z * 0.94], [-0.42, 0.98, z * 0.94]], 0.02, 'paleWood'),
      block([-0.3, 0.32], [0.56, 0.585], around(z * 1.08, 0.075), 'paleWood', { round: 0.01, runs: 0 }), rod([[0.24, 0.31, z * 1.08], [0.27, 0.57, z * 1.08]], 0.016, 'paleWood'),
    ]),
    ...([[0.49, 0.4], [-0.42, 0.98], [-0.6, 0.03]] as const).map(([x, y]) => rod([[x, y, -0.29], [x, y, 0.29]], 0.018, 'paleWood')),
    cloth([0, 0, 0], 0, [[-0.42, 1], [-0.33, 0.78], [-0.2, 0.55], [-0.05, 0.38], [0.12, 0.31], [0.32, 0.34], [0.49, 0.42]], 0.5, 'linen', 0, 0),
    cushion([-0.29, 0.85, 0], [0.045, 0.1, 0.2], 'linen', { round: 0.04, puffs: 0.4, leans: 0.62 }),
  ],
  bodies: [boxOf([-0.45, 0.45], [0, 0.42], [-0.3, 0.3]), boxOf([-0.42, -0.2], [0, 0.98], [-0.3, 0.3])],
  accepts: [takesSitter({ front: 0.49, back: -0.35, tall: 0.33, half: 0.25, reclined: { fromFront: 0.41, leans: 30 } })],
});

export const lantern = (tall = 0.62): PieceMade => ({
  name: 'lantern',
  seen: 'whole',
  solids: [
    turned([0, -0.5, 0], 'iron', [[0.05, 0], [0.05, 0.5 + tall * 0.55], [0.072, 0.5 + tall * 0.57], [0.072, 0.5 + tall * 0.6], [0.05, 0.5 + tall * 0.6]]),
    turned([0, tall * 0.6, 0], 'lantern', [[0.052, 0], [0.058, tall * 0.13], [0.052, tall * 0.26]]),
    turned([0, tall * 0.86, 0], 'iron', [[0.07, 0], [0.09, 0.012], [0.05, 0.055], [0.012, 0.075], [0.001, 0.09]]),
    ...[0, 1, 2, 3].map((nth) => rod([[Math.cos((nth * Math.PI) / 2) * 0.062, tall * 0.6, Math.sin((nth * Math.PI) / 2) * 0.062], [Math.cos((nth * Math.PI) / 2) * 0.062, tall * 0.88, Math.sin((nth * Math.PI) / 2) * 0.062]], 0.005, 'iron', 4)),
  ],
  bodies: [boxOf([-0.07, 0.07], [-0.5, tall], [-0.07, 0.07])],
  lamps: [{ at: [0, tall * 0.75, 0], power: 0.7, burns: 'at dusk' }],
});

export const flowerPot = (finish: FinishName = 'redPetal'): PieceMade => ({ ...laden({ name: 'flower pot', solids: [turned([0, 0, 0], 'wicker', [[0.15, 0], [0.2, 0.2], [0.22, 0.34], [0.2, 0.34], [0.001, 0.3]])], bodies: [boxOf([-0.2, 0.2], [0, 0.36], [-0.2, 0.2])] }, [bouquet(11, 0.24, [finish, 'leaf', finish], 'wicker'), [0, 0.14, 0]], [bouquet(6, 0.16, ['leaf', finish], 'wicker'), [0.05, 0.13, 0.05], 1.1]) });

export const woodPile = (long: number, tall: number): PieceMade => {
  const across = 0.115;
  const rows = Math.floor(tall / (across * 0.88));
  const logs = Array.from({ length: rows }, (_, row) => Array.from({ length: Math.floor(long / across) - (row % 2) }, (__, nth) => ({ z: -long / 2 + across * (0.5 + nth + 0.5 * (row % 2)), y: across * (0.5 + row * 0.88) }))).flat();
  return {
    name: 'wood pile',
    solids: logs.flatMap(({ z, y }, nth) => {
      const thick = across * (0.44 + 0.06 * Math.sin(nth * 3.7));
      return [rod([[-0.17, y, z], [0.165 + 0.02 * Math.sin(nth * 5.1), y, z]], thick, 'bark'), rod([[0.168 + 0.02 * Math.sin(nth * 5.1), y, z], [0.173 + 0.02 * Math.sin(nth * 5.1), y, z]], thick * 0.87, 'logEnd')];
    }),
    bodies: [boxOf([-0.18, 0.18], [0, rows * across * 0.88], [-long / 2, long / 2])],
  };
};

export const mantelThings = (long: number): PieceMade => fastened(laden({ name: 'mantel things', solids: [] },
  [candlestick(0.22), [0, 0, -long / 2 + 0.16]], [candlestick(0.16), [0.02, 0, -long / 2 + 0.32]], [candlestick(0.24), [0, 0, long / 2 - 0.16]],
  [pileOfBooks(['bookRed', 'bookTan', 'bookGreen']), [0, 0, long / 2 - 0.5], 1.4], [bouquet(6, 0.12, ['leaf', 'petal']), [0.01, 0, -long / 2 + 0.6]]));
