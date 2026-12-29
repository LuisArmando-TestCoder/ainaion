/** @central The plan of the land of stone roots, before any stone is shaped: the roots of an ancient tree of stone, left bare. Every root is one line of points with a girth. The trunk hangs in the mist above, the steep roots come down from it, the broad ones wind round it slowly enough to walk on, arches leave one root and join another, and all of them end in the floor of the deep, where the earth is torn open over the great cave and two rows of ribs make a hall above it. The net of the mycelium grows from the paths last, and only when someone asks for the roots, since the page itself needs just the ways. Plan metres run x across, y up and z inward, and the way in is the origin. */
import { diceOf } from '../sanctuary-plan.ts';
import { intoWall } from './gorge.ts';
import { greatDescent, greatDryFloor, greatVines } from './great-cave.ts';
import type { Hollow } from './hollow.ts';
import { growMycelium } from './mycelium.ts';
import { planRooms, type Room } from './rooms.ts';
import { smoothstep } from '../../math/smoothstep.ts';

export type Spot = readonly [x: number, y: number, z: number];

export const ROOTS = {
  seed: 5,
  heart: [0, 118],
  crown: 92,
  crownWide: 13,
  floor: -150,
  step: 3.5,
  buttress: { girth: 15, behind: 13, foot: 24 },
  way: { turns: 1.15, girth: [6.4, 8.2], reach: [88, 56], lawn: 0.28 },
  climb: { turns: -0.75, girth: [6.2, 8.6], reach: [112, 128, 200], ends: 168, lawn: 0.3 },
  winding: { count: 2, turns: [0.55, 1.05], girth: [4.2, 7.6], from: [-12, 34], reach: [42, 112], lawn: 0.3 },
  steep: { count: 0, turns: [0.3, 0.85], girth: [1.5, 6], reach: [30, 128] },
  arches: { count: 0, girth: [1.4, 3.6], within: [16, 46], rises: 0.34, lawn: 0.22 },
  terrace: { rise: 2.6, soft: 0.42 },
  sway: { across: 8, along: 0.0085, down: 3 },
  hall: { from: 26, to: 214, half: 17, tall: 46, every: 17, girth: [2.6, 4.4], sinks: 7 },
  bowl: { along: 70, from: 54, to: 150, rises: 52, steep: 1.7 },
  end: 219,
  spans: { count: 54, girth: 4.8, along: [-240, 560], low: -92, high: 150, drifts: 80, rises: 70, inWall: 9, step: 7, clearOfWays: 12, clearOfPass: 42, triesEach: 40 },
} as const;

export interface RootPoint {
  readonly at: Spot;
  readonly girth: number;
}

export type RootKind = 'buttress' | 'way' | 'winding' | 'steep' | 'arch' | 'rib' | 'strand' | 'span';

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
  readonly from?: Spot;
}

function wound({ angle, turns, reach, fall, girth, swells, held, from }: Course, dice: Dice): RootPoint[] {
  const sway = swayOf(dice);
  const pieces = 420;
  const points: RootPoint[] = [];
  let metres = 0;
  let last: Spot | undefined;
  for (let index = 0; index <= pieces; index++) {
    const share = index / pieces;
    const [x, y, z] = round(angle + turns * TURN * share, reach(share), fall(share));
    const moved = sway(metres);
    const loose = held(share);
    const joins = from ? 1 - smoothstep(0, 0.12, share) : 0;
    const free: Spot = [x + moved[0] * loose, y + moved[1] * loose, z + moved[2] * loose];
    const at: Spot = from ? [free[0] + (from[0] - free[0]) * joins, free[1] + (from[1] - free[1]) * joins, free[2] + (from[2] - free[2]) * joins] : free;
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
  const { turns, girth, reach, lawn } = ROOTS.way;
  const { heart, floor } = ROOTS;
  const start: Spot = [0, -girth[0] * lawn, 4];
  const lead: RootPoint[] = Array.from({ length: 8 }, (_, index) => ({ at: [0, start[1], start[2] + index * 2.2], girth: girth[0] + 1.6 * (1 - index / 8) }));
  const middle = heart[1];
  const round = wound({
    angle: 0,
    turns,
    reach: (share) => between([middle - 21, reach[1]], share) - Math.sin(Math.PI * share) * 4 + (reach[0] - middle + 21) * smoothstep(0.02, 0.2, share) * (1 - share),
    fall: (share) => start[1] + (floor - 6 - start[1]) * share ** 1.04,
    girth,
    swells: 0.6,
    held: (share) => 0.8 * smoothstep(0.03, 0.14, share),
  }, dice);
  return { kind: 'way', points: [...lead, ...stepped(footed(round), 1)], lawn };
}

function climbOut(dice: Dice): Root {
  const { turns, girth, reach, ends, lawn } = ROOTS.climb;
  const start = -ROOTS.way.girth[0] * ROOTS.way.lawn;
  const points = wound({
    angle: 0,
    turns,
    reach: (share) => between([reach[0], reach[1]], smoothstep(0, 0.3, share)) + (reach[2] - reach[1]) * smoothstep(0.72, 1, share),
    fall: (share) => start + (ends - girth[0] * lawn - start) * share - 2.4 * (1 - smoothstep(0.01, 0.06, share)),
    girth,
    swells: 2.2,
    held: (share) => 0.7 * smoothstep(0.03, 0.14, share) * (1 - smoothstep(0.86, 0.97, share)),
  }, dice);
  return { kind: 'way', points: stepped(points, 1), lawn };
}

function nearestOn(roots: readonly Root[], at: Spot): Spot {
  let best: Spot = at;
  let metres = Infinity;
  for (const { points } of roots) {
    for (const point of points) {
      const off = gap(point.at, at);
      if (off < metres) [best, metres] = [point.at, off];
    }
  }
  return best;
}

function steepRoots(dice: Dice): Root[] {
  const { count, turns, girth, reach } = ROOTS.steep;
  return Array.from({ length: count }, (_, index): Root => {
    const lands = between(reach, ((index * 0.618) % 1) * 0.8 + 0.2 * dice());
    const turn = between(turns, dice()) * (dice() < 0.72 ? 1 : -1);
    const wide = between(girth, dice() ** 1.8);
    const spread = 0.35 + 0.5 * dice();
    return {
      kind: 'steep',
      lawn: undefined,
      points: footed(wound({
        angle: ((index + 0.7 * dice()) / count) * TURN,
        turns: turn,
        reach: (share) => ROOTS.crownWide * 0.5 + (lands - ROOTS.crownWide * 0.5) * smoothstep(0, spread, share) + 8 * share,
        fall: (share) => ROOTS.crown - (ROOTS.crown - ROOTS.floor + 60) * (0.42 * share + 0.58 * share ** 1.7),
        girth: [wide * 0.78, wide * 1.16],
        swells: dice() * TURN,
        held: (share) => smoothstep(0.05, 0.3, share),
      }, dice)),
    };
  });
}

function windingRoots(dice: Dice, steep: readonly Root[]): Root[] {
  const { count, turns, girth, from, reach, lawn } = ROOTS.winding;
  return Array.from({ length: count }, (_, index): Root => {
    const angle = ((index + 0.5) / count) * TURN + 0.5 * dice();
    const [out, into] = [between(reach, 0.35 + 0.65 * dice()), between(reach, dice())];
    const start = between(from, (index + dice()) / count);
    const way = index % 2 === 0 ? -1 : 1;
    const wide = between(girth, dice());
    const points = wound({
      angle,
      turns: way * between(turns, dice()),
      reach: (share) => between([out, into], smoothstep(0, 1, share)),
      fall: (share) => start + (ROOTS.floor - 30 - start) * share ** 1.12,
      girth: [wide * 0.82, wide * 1.12],
      swells: dice() * TURN,
      held: () => 1,
      from: nearestOn(steep, round(angle, out, start)),
    }, dice);
    return { kind: 'winding', lawn, points: stepped(footed(points), 1) };
  });
}

function archBetween(from: RootPoint, to: RootPoint, wide: number, dice: Dice): Root {
  const metres = gap(from.at, to.at);
  const rises = metres * ROOTS.arches.rises * (dice() < 0.7 ? 1 : -0.55);
  const [bendX, bendZ] = [(dice() - 0.5) * metres * 0.4, (dice() - 0.5) * metres * 0.4];
  const pieces = Math.max(5, Math.ceil(metres / 2.5));
  const isLevel = Math.abs(to.at[1] - from.at[1]) < metres * 0.42;
  const points = Array.from({ length: pieces + 1 }, (_, index): RootPoint => {
    const share = index / pieces;
    const belly = Math.sin(Math.PI * share);
    const mixed = [0, 1, 2].map((axis) => from.at[axis]! + (to.at[axis]! - from.at[axis]!) * share);
    return { at: [mixed[0]! + bendX * belly, mixed[1]! + rises * belly, mixed[2]! + bendZ * belly], girth: wide * (1 + 0.55 * (1 - belly) ** 2) };
  });
  return { kind: 'arch', lawn: isLevel ? ROOTS.arches.lawn : undefined, points };
}

function arches(dice: Dice, roots: readonly Root[]): Root[] {
  const { count, girth, within } = ROOTS.arches;
  const made: Root[] = [];
  for (let tries = 0; tries < count * 60 && made.length < count; tries++) {
    const [one, other] = [roots[Math.floor(dice() * roots.length)]!, roots[Math.floor(dice() * roots.length)]!];
    if (one === other) continue;
    const [from, to] = [one.points[Math.floor(dice() * one.points.length)]!, other.points[Math.floor(dice() * other.points.length)]!];
    const metres = gap(from.at, to.at);
    if (metres < within[0] || metres > within[1] || Math.max(from.at[1], to.at[1]) > 62) continue;
    made.push(archBetween(from, to, Math.min(between(girth, dice()), 0.8 * Math.min(from.girth, to.girth)), dice));
  }
  return made;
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

const apartFrom = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function wallAt(side: number, y: number, z: number): number | undefined {
  if (intoWall(0, y, z) >= 0) return undefined;
  let [air, stone] = [0, 420];
  for (let round = 0; round < 22; round++) {
    const middle = (air + stone) / 2;
    if (intoWall(side * middle, y, z) < 0) air = middle;
    else stone = middle;
  }
  return side * stone;
}

export function spans(dice: () => number, ways: readonly Root[], pass: Spot): Root[] {
  const { count, triesEach, girth, along, low, high, drifts, rises, inWall, step, clearOfWays, clearOfPass } = ROOTS.spans;
  const walked = ways.flatMap(({ points }) => points.map(({ at }) => at));
  const isClear = ({ at }: RootPoint): boolean => apartFrom(at, pass) > clearOfPass && walked.every((spot) => apartFrom(at, spot) > clearOfWays);
  const made: Root[] = [];
  for (let tries = 0; made.length < count; tries++) {
    if (tries >= count * triesEach) throw new Error(`only ${made.length} of ${count} great spans found room clear of the ways after ${tries} tries`);
    const side = dice() < 0.5 ? -1 : 1;
    const [fromZ, fromY] = [between(along, dice()), between([low, high], dice())];
    const [toZ, toY] = [fromZ + (2 * dice() - 1) * drifts, Math.max(low, Math.min(high, fromY + (2 * dice() - 1) * rises))];
    const [fromX, toX] = [wallAt(side, fromY, fromZ), wallAt(-side, toY, toZ)];
    if (fromX === undefined || toX === undefined) continue;
    const [startX, endX] = [fromX + side * inWall, toX - side * inWall];
    const pieces = Math.max(2, Math.ceil(Math.hypot(endX - startX, toY - fromY, toZ - fromZ) / step));
    const points = Array.from({ length: pieces + 1 }, (_, index): RootPoint => {
      const share = index / pieces;
      const soft = smoothstep(0, 1, share);
      return { at: [startX + (endX - startX) * share, fromY + (toY - fromY) * soft, fromZ + (toZ - fromZ) * soft], girth };
    });
    if (points.every(isClear)) made.push({ kind: 'span', lawn: undefined, points });
  }
  return made;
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
  const steep = steepRoots(dice);
  const winding = windingRoots(dice, steep);
  const climb = climbOut(diceOf(seed, 72));
  const joined = [way, ...steep, ...winding];
  const [x, middle] = ROOTS.heart;
  const end = middle + ROOTS.end;
  const rooms = planRooms(way);
  const pass: Spot = [x, greatDryFloor(x, end), end];
  const descent = greatDescent(way.points.at(-1)!.at);
  const old = [descent, ...greatVines(diceOf(seed, 74)), buttress, way, climb, ...winding, ...steep, ...arches(dice, joined), ...ribs(dice)];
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
      const strands = growMycelium([way, climb, ...winding], floorUnder, pass);
      whole = [...old, ...strands, ...spans(diceOf(seed, 73), [descent, way, climb, ...winding, ...strands], pass)];
      return whole;
    },
  };
}
