/** @central The front of a hotel, all that is built of it outside, and it is built as a mason would: a wall of dressed stones in rows of uneven height on a bed of mortar, a plinth under it, long and short blocks up both sides of the gate and wedges over it with a key in the middle. Where the wall meets its little cave, rough stones close the gap to the living rock, so the wall has no edge. Before the gate lies a path of worn flags, and two lanterns hang on iron that was bent by a smith. Every stone is an outline that stands out by a height, never a picture of one. */
import { archStones, type Boulder, chanceOf, coursesIn, type Flat, jambStones, type LaidStone, openedBy, type RoundOpening } from '../../mappings/geometry/index.ts';
import { block, type Doorway, walled } from '../burrow/index.ts';
import { HOTEL, type HotelSpot } from './hotel-measures.ts';
import { HOTEL_MOUTH, mouthAir, mouthEdge } from './hotel-mouth.ts';
import { type Furnished, type Furnishing, lantern, type RaisedPart, type Rod, type Solid, together } from './hotel-pieces.ts';
import { gatesOf, type HotelPlan } from './hotel-plan.ts';

export const HOTEL_FRONT = {
  stones: { tall: [0.24, 0.38], long: [0.42, 0.95], joint: 0.014, rise: [0.014, 0.034], bevel: 0.011, leans: 0.014, level: 0.02 },
  plinth: { tall: 0.34, rise: 0.06, bevel: 0.03 },
  arch: { count: 13, deep: 0.36, key: 1.28, joint: 0.01, rise: 0.055, keyed: 0.085, bevel: 0.016 },
  jamb: { tall: 0.31, wide: [0.3, 0.46] },
  flags: { tall: [0.5, 0.78], long: [0.6, 1.25], joint: 0.022, bed: 0.04, sinks: 0.008, bevel: 0.014, leans: 0.006 },
  collar: { count: 38, half: [0.17, 0.34], strays: 0.12, rows: [{ ahead: 0.04, out: -0.2, size: 1 }, { ahead: -0.16, out: -0.04, size: 1.15 }], from: -0.46 },
  lantern: { cord: 0.3, power: 5, bar: 0.011 },
} as const;

const { half, from, to, paved, lanterns } = HOTEL.porch;
const { stones, plinth, arch, jamb, flags, collar } = HOTEL_FRONT;
const OUT: HotelSpot = [-1, 0, 0];
const UP: HotelSpot = [0, 1, 0];

export interface HotelFront {
  readonly built: readonly Solid[];
  readonly furnished: Furnished;
}

const onWall = ([along, up]: Flat): HotelSpot => [0, up, along];
const between = ([least, most]: readonly [number, number], share: number): number => least + (most - least) * share;

const openingOf = ({ low, high, rise }: Doorway): RoundOpening => ({ half: (high[2] - low[2]) / 2, floor: low[1], spring: high[1] - rise, rise });

interface Dressed {
  readonly rise: number;
  readonly bevel: number;
  readonly leans?: number;
  readonly joint?: number;
}

const onFace = ({ outline, own }: LaidStone, { rise, bevel, leans = 0, joint = stones.joint }: Dressed): RaisedPart => ({
  outline: outline.map(onWall),
  out: OUT,
  rise,
  bevel,
  tilts: [0, leans * (own[1] - 0.5), leans * (own[2] - 0.5)],
  level: stones.level,
  grows: joint / 2,
  paint: 'stone',
  own: own[0],
  grain: 'aside',
});

const isBare = ({ outline }: LaidStone): boolean => outline.some(([along, up]) => mouthAir([-0.05, up, along]) > -collar.half[0]);

function wallStones(seed: number, opening: RoundOpening): readonly RaisedPart[] {
  const foot = { ...opening, floor: 0 };
  const rows = coursesIn({ along: [-half, half], up: [plinth.tall, HOTEL_MOUTH.tall + collar.half[1]], tall: stones.tall, long: stones.long, joint: stones.joint, seed });
  const low = coursesIn({ along: [-half, half], up: [0, plinth.tall], tall: [plinth.tall, plinth.tall], long: stones.long, joint: stones.joint, seed: seed + 1 });
  const opened = (laid: readonly LaidStone[]): readonly LaidStone[] => laid.flatMap((stone) => openedBy(foot, stone, 0)).filter(isBare);
  return [
    ...opened(rows).map((stone) => onFace(stone, { rise: between(stones.rise, stone.own[0]), bevel: stones.bevel, leans: stones.leans })),
    ...opened(low).map((stone) => onFace(stone, { rise: plinth.rise, bevel: plinth.bevel, leans: stones.leans })),
  ];
}

function gateStones(seed: number, opening: RoundOpening): readonly RaisedPart[] {
  const key = (arch.count - 1) / 2;
  return [
    ...archStones(opening, { ...arch, seed }).map((stone, nth) => onFace(stone, { rise: nth === key ? arch.keyed : arch.rise, bevel: arch.bevel, joint: arch.joint })),
    ...jambStones(opening, { ...jamb, joint: arch.joint, seed }).map((stone) => onFace(stone, { rise: arch.rise, bevel: arch.bevel, joint: arch.joint })),
  ];
}

function pathOf(seed: number): Furnishing {
  const { bed, sinks } = flags;
  const on = (high: number) => ([aside, ahead]: Flat): HotelSpot => [ahead, high, aside];
  const laid = coursesIn({ ...flags, along: [-paved.half, paved.half], up: [-paved.out, 0], seed });
  const edge = coursesIn({ along: [-paved.half, paved.half], up: [-paved.thick, -bed], tall: [paved.thick, paved.thick], long: stones.long, joint: stones.joint, seed: seed + 2 });
  return {
    blocks: [{ ...block([-paved.out, 0], [-paved.thick, -bed], [-paved.half, paved.half]), paint: 'mortar', isSoft: true }],
    bodies: [block([-paved.out, 0], [-paved.thick, 0], [-paved.half, paved.half])],
    raised: [
      ...laid.map(({ outline, own }): RaisedPart => ({ outline: outline.map(on(-bed)), out: UP, rise: bed - sinks * own[0], bevel: flags.bevel, tilts: [flags.leans * (own[1] - 0.5), 0, flags.leans * (own[2] - 0.5)], level: bed - sinks / 2, grows: flags.joint / 2, paint: 'flag', own: own[0], grain: 'aside' })),
      ...edge.map((stone): RaisedPart => ({ ...onFace(stone, { rise: between(stones.rise, stone.own[0]), bevel: stones.bevel }), outline: stone.outline.map(([aside, up]) => [-paved.out, up, aside]) })),
    ],
  };
}

function collarStones(seed: number): readonly (Boulder & { readonly paint: 'rubble'; readonly away: HotelSpot })[] {
  const sweep = Math.PI - 2 * collar.from;
  return collar.rows.flatMap(({ ahead, out, size }, row) => Array.from({ length: collar.count }, (_, nth) => {
    const own = chanceOf(seed, row, nth);
    const turn = collar.from + ((nth + 0.5 + 0.5 * row + 0.3 * (own - 0.5)) / collar.count) * sweep;
    const [up, aside] = mouthEdge(Math.min(ahead, -0.05), turn);
    const around: HotelSpot = [0, Math.cos(turn), -Math.sin(turn)];
    const outward: HotelSpot = [0, Math.sin(turn), Math.cos(turn)];
    const wide = size * between(collar.half, chanceOf(seed, row, nth, 4) ** 1.6);
    const strays = out + collar.strays * (chanceOf(seed, row, nth, 5) - 0.5);
    return {
      at: [ahead + collar.strays * (own - 0.5), up + strays * outward[1], aside + strays * outward[2]] as const,
      half: [wide * (0.75 + 0.4 * chanceOf(seed, nth, 9)), wide * 0.85, wide * 1.35] as const,
      axes: [OUT, outward, around] as const,
      own,
      paint: 'rubble' as const,
      away: [1, 0, 0] as const,
    };
  }));
}

function bracket(side: number): Furnishing {
  const { bar, cord } = HOTEL_FRONT.lantern;
  const aside = side * lanterns.aside;
  const at = (ahead: number, up: number): HotelSpot => [-ahead, lanterns.up + up, aside];
  const steps = (count: number): readonly number[] => Array.from({ length: count + 1 }, (_, nth) => nth / count);
  const arm: Rod = { paint: 'iron', sides: 6, points: steps(9).map((share) => at(lanterns.out * share, cord + 0.012 + 0.085 * Math.sin(Math.PI * share) * (1 - 0.3 * share))), girths: steps(9).map((share) => bar * (1.15 - 0.35 * share)) };
  const scroll: Rod = {
    paint: 'iron',
    sides: 6,
    points: steps(18).map((share) => {
      const [turn, reach] = [-2.6 + share * 7.6, 0.125 * (1 - 0.78 * share)];
      return at(0.14 + reach * Math.cos(turn), cord - 0.07 + reach * Math.sin(turn));
    }),
    girths: steps(18).map((share) => bar * (0.9 - 0.3 * share)),
  };
  const plate = [[-0.028, 0.06], [0, 0.03], [0.028, 0.06], [0.028, 0.38], [0, 0.42], [-0.028, 0.38]] as const;
  return {
    rods: [arm, scroll],
    raised: [{ outline: plate.map(([along, up]): HotelSpot => [-0.02, lanterns.up + up, aside + along]), out: OUT, rise: 0.026, bevel: 0.004, paint: 'iron', own: 0.4 + 0.1 * side, grain: 'up' }],
  };
}

const lampOn = (side: number): Furnishing => lantern([-lanterns.out, lanterns.up, side * lanterns.aside], HOTEL_FRONT.lantern.cord, HOTEL_FRONT.lantern.power, 'iron');

export function frontOf(plan: HotelPlan): HotelFront {
  const gates = gatesOf(plan);
  const { seed } = plan.recipe;
  return {
    built: walled(block([0, plan.recipe.hall.front], [from, to], [-half, half]), gates, 2).map((each): Solid => ({ ...each, paint: 'mortar' })),
    furnished: together([
      ...[-1, 1].flatMap((side) => [lampOn(side), bracket(side)]),
      pathOf(seed),
      ...gates.map((gate): Furnishing => ({ raised: [...wallStones(seed, openingOf(gate)), ...gateStones(seed, openingOf(gate))] })),
      { rocks: collarStones(seed) },
    ]),
  };
}

export function isPaved({ inHotel }: HotelPlan, spot: HotelSpot, wider: number): boolean {
  const [ahead, up, aside] = inHotel(spot);
  return ahead > -paved.out - wider && ahead < to && Math.abs(aside) < paved.half + wider && Math.abs(up) < paved.reach;
}
