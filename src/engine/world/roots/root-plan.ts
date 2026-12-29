/** @central The plan of the land of stone roots, before any stone is shaped: the roots of an ancient tree of stone, left bare. Every root is one line of points with a girth. Two broad ways set out from the rift, one winding down in long bends to the deep and one up to the rim, and both are gentle enough to walk. In the deep the earth is torn open over the great cave, and two rows of ribs make a hall above it. The strands of the mycelium lead on from the ways, and the labyrinth towers round them all; both grow last, and only when someone asks for the roots, since the page itself needs just the ways. Plan metres run x across, y up and z inward, and the way in is the origin. */
import { diceOf } from '../sanctuary-plan.ts';
import { greatDescent, greatDryFloor, greatVines } from './great-cave.ts';
import type { Hollow } from './hollow.ts';
import { pathToHotel } from './hotel-path.ts';
import { growLabyrinth, linkStrands } from './labyrinth.ts';
import { type Winding, windingWay } from './winding-way.ts';
import { growMycelium } from './mycelium.ts';
import { RIFT } from './rift.ts';
import { planRooms, type Room } from './rooms.ts';
import { smoothstep } from '../../math/smoothstep.ts';

export type Spot = readonly [x: number, y: number, z: number];

export const ROOTS = {
  seed: 5,
  heart: [0, 118],
  floor: -150,
  step: 3.5,
  buttress: { girth: 15, behind: 13, foot: 24 },
  way: { turns: 1.15, girth: [6.4, 8.2], reach: [84, 48], lawn: 0.28, winds: { after: 0.09, bends: 5, swing: 1.1 }, falls: 2 },
  climb: { turns: -1.75, girth: [6.2, 8.6], reach: [112, 128, 200], ends: 168, lawn: 0.3, winds: { after: 0.06, bends: 12, swing: 0.7 } },
  terrace: { rise: 2.6, soft: 0.42 },
  sway: { across: 8, along: 0.0085, down: 3 },
  hall: { from: 26, to: 214, half: 17, tall: 46, every: 17, girth: [2.6, 4.4], sinks: 7 },
  bowl: { along: 70, from: 54, to: 150, rises: 52, steep: 1.7 },
  end: 219,
} as const;

export interface RootPoint {
  readonly at: Spot;
  readonly girth: number;
}

export type RootKind = 'buttress' | 'way' | 'steep' | 'rib' | 'strand' | 'limb' | 'link';

export interface Root {
  readonly kind: RootKind;
  readonly points: readonly RootPoint[];
  readonly lawn: number | undefined;
}

export interface RootPlan {
  readonly roots: readonly Root[];
  readonly way: Root;
  readonly climb: Root;
  readonly descent: Root;
  readonly pass: Spot;
  readonly rooms: readonly Room[];
  readonly hollows: readonly Hollow[];
}

type Dice = () => number;
type Range = readonly [number, number];

const TURN = 2 * Math.PI;
const between = ([low, high]: Range, share: number): number => low + (high - low) * share;
const gap = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const round = (angle: number, reach: number, y: number): Spot => [ROOTS.heart[0] + Math.sin(angle) * reach, y, ROOTS.heart[1] - Math.cos(angle) * reach];

export function floorUnder(x: number, z: number): number {
  const { floor, bowl, hall, heart } = ROOTS;
  const ahead = z - heart[1];
  const inHall = smoothstep(hall.from - 20, hall.from + 24, ahead);
  const aside = Math.abs(x);
  const round = Math.hypot(x, Math.max(-bowl.along, Math.min(bowl.along, ahead)));
  const rim = Math.max(0, (round - bowl.from) / (bowl.to - bowl.from));
  const wall = smoothstep(hall.half + 2, hall.half + 40, aside);
  return floor + bowl.rises * (Math.min(1.3, rim ** bowl.steep) * (1 - inHall) + 0.7 * wall * inHall) - hall.sinks * smoothstep(hall.from, hall.to, ahead);
}

export function terraced(y: number, share = 1): number {
  const { rise, soft } = ROOTS.terrace;
  const level = y / rise;
  const step = Math.floor(level);
  return y + (((step + smoothstep(0.5 - soft / 2, 0.5 + soft / 2, level - step)) * rise) - y) * share;
}

function swayOf(dice: Dice): (metres: number) => Spot {
  const { across, along, down } = ROOTS.sway;
  const turns = Array.from({ length: 6 }, () => dice() * TURN);
  const wave = (metres: number, which: number): number => 0.62 * Math.sin(metres * along * TURN * 0.6 + turns[which]!) + 0.38 * Math.sin(metres * along * TURN * 1.55 + turns[which + 1]!);
  return (metres) => [wave(metres, 0) * across, wave(metres, 2) * down, wave(metres, 4) * across];
}

function evenly(points: readonly RootPoint[]): RootPoint[] {
  const kept: RootPoint[] = [points[0]!];
  for (const point of points) if (gap(point.at, kept.at(-1)!.at) >= ROOTS.step) kept.push(point);
  return kept;
}

interface Course {
  readonly angle: number;
  readonly turns: number;
  readonly reach: (share: number) => number;
  readonly fall: (share: number) => number;
  readonly girth: Range;
  readonly swells: number;
  readonly held: (share: number) => number;
  readonly winds?: Winding;
}

const STRAIGHT_ON: Winding = { after: 0, bends: 1, swing: 0 };

function wound({ angle, turns, reach, fall, girth, swells, held, winds = STRAIGHT_ON }: Course, dice: Dice): RootPoint[] {
  const sway = swayOf(dice);
  const pieces = 420;
  const course = windingWay(winds, Math.abs(turns) * TURN * reach(0.5), pieces);
  const points: RootPoint[] = [];
  let metres = 0;
  let last: Spot | undefined;
  for (let index = 0; index <= pieces; index++) {
    const { ahead, aside } = course[index]!;
    const share = index / pieces;
    const loose = held(share);
    const [x, y, z] = round(angle + turns * TURN * ahead, reach(ahead) + aside * loose, fall(share));
    const moved = sway(metres);
    const at: Spot = [x + moved[0] * loose, y + moved[1] * loose, z + moved[2] * loose];
    metres += last ? gap(at, last) : 0;
    last = at;
    points.push({ at, girth: between(girth, 0.5 + 0.5 * Math.sin(metres * 0.045 + swells)) });
  }
  return evenly(points);
}

function footed(points: readonly RootPoint[]): RootPoint[] {
  const last = points.findIndex(({ at }) => at[1] < floorUnder(at[0], at[2]) - 2);
  return points.slice(0, last < 0 ? points.length : last + 1);
}

const stepped = (points: readonly RootPoint[], share: number): RootPoint[] => points.map(({ at, girth }) => ({ at: [at[0], terraced(at[1], share), at[2]], girth }));

function wayDown(dice: Dice): Root {
  const { turns, girth, reach, lawn, winds, falls } = ROOTS.way;
  const { heart, floor } = ROOTS;
  const start: Spot = [0, RIFT.sunk - girth[0] * lawn, 4];
  const lead: RootPoint[] = Array.from({ length: 8 }, (_, index) => ({ at: [0, start[1], start[2] + index * 2.2], girth: girth[0] + 1.6 * (1 - index / 8) }));
  const middle = heart[1];
  const round = wound({
    angle: 0,
    turns,
    reach: (share) => between([middle - 21, reach[1]], share) - Math.sin(Math.PI * share) * 4 + (reach[0] - middle + 21) * smoothstep(0.02, 0.2, share) * (1 - share),
    fall: (share) => start[1] + (floor - 6 - start[1]) * share ** falls,
    girth,
    swells: 0.6,
    winds,
    held: (share) => 0.8 * smoothstep(0.03, 0.14, share),
  }, dice);
  return { kind: 'way', points: [...lead, ...stepped(footed(round), 1)], lawn };
}

function climbOut(dice: Dice): Root {
  const { turns, girth, reach, ends, lawn, winds } = ROOTS.climb;
  const start = RIFT.sunk - ROOTS.way.girth[0] * ROOTS.way.lawn;
  const points = wound({
    angle: 0,
    turns,
    reach: (share) => between([reach[0], reach[1]], smoothstep(0, 0.3, share)) + (reach[2] - reach[1]) * smoothstep(0.72, 1, share),
    fall: (share) => start + (ends - girth[0] * lawn - start) * share - 2.4 * (1 - smoothstep(0.01, 0.06, share)),
    girth,
    swells: 2.2,
    winds,
    held: (share) => 0.7 * smoothstep(0.03, 0.14, share) * (1 - smoothstep(0.86, 0.97, share)),
  }, dice);
  return { kind: 'way', points: stepped(points, 1), lawn };
}

function ribs(dice: Dice): Root[] {
  const { from, to, half, tall, every, girth } = ROOTS.hall;
  const [x, middle] = ROOTS.heart;
  const count = Math.floor((to - from) / every);
  return Array.from({ length: count * 2 }, (_, index): Root => {
    const [side, row] = [index % 2 === 0 ? -1 : 1, Math.floor(index / 2)];
    const z = middle + from + (row + 0.5) * every + (dice() - 0.5) * 5;
    const [wide, high, leans] = [between(girth, dice()), tall * (0.84 + 0.3 * dice()), (dice() - 0.5) * 16];
    const points = Array.from({ length: 24 }, (_, piece): RootPoint => {
      const share = piece / 23;
      const turn = share * Math.PI * 0.62;
      const aside = (half + 5) * Math.cos(turn) + 3 * (1 - share) ** 3;
      const twist = Math.sin(share * 5 + index) * 1.6;
      return { at: [x + side * aside + twist, floorUnder(x + side * (half + 5), z) - 5 + (high + 5) * Math.sin(turn), z + leans * share * share + twist], girth: wide * (1.5 - 0.75 * smoothstep(0, 0.55, share)) };
    });
    return { kind: 'rib', lawn: undefined, points };
  });
}

export function planRoots(seed: number = ROOTS.seed): RootPlan {
  const dice = diceOf(seed, 71);
  const { girth, behind, foot } = ROOTS.buttress;
  const buttress: Root = {
    kind: 'buttress',
    lawn: undefined,
    points: Array.from({ length: 40 }, (_, index): RootPoint => {
      const y = 30 - index * 5.6;
      const swells = Math.max(0, (-y - 20) / 120);
      return { at: [6 * Math.sin(y * 0.03), y, -behind - foot * 0.2 * swells + 7 * Math.sin(y * 0.021) ** 2], girth: girth * (0.85 + 0.35 * swells) * (1 - 0.9 * smoothstep(-24, 30, y)) };
    }).filter(({ at }) => at[1] > floorUnder(at[0], at[2]) - 14),
  };
  const way = wayDown(dice);
  const climb = climbOut(diceOf(seed, 72));
  const [x, middle] = ROOTS.heart;
  const end = middle + ROOTS.end;
  const rooms = planRooms(way);
  const pass: Spot = [x, greatDryFloor(x, end), end];
  const descent = greatDescent(way.points.at(-1)!.at);
  const old = [descent, ...greatVines(diceOf(seed, 74)), buttress, way, climb, ...ribs(dice)];
  let whole: readonly Root[] | undefined;
  return {
    way,
    climb,
    descent,
    pass,
    rooms,
    hollows: rooms.map(({ hollow }) => hollow),
    get roots() {
      if (whole) return whole;
      const toHotel = pathToHotel(climb);
      const walked = [way, climb, toHotel];
      const strands = growMycelium(walked, floorUnder, pass);
      const limbs = growLabyrinth([descent, ...walked, ...strands], floorUnder, pass, terraced);
      whole = [...old, toHotel, ...strands, ...limbs, ...linkStrands(strands, limbs, [descent, ...walked], floorUnder)];
      return whole;
    },
  };
}
