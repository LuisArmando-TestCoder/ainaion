/** @central What a bridge of stone is made of and why each part is there. Round arches stand on piers, and the piers widen in stages towards the deep, with pointed cutwaters and a sloped ledge where each stage draws in. Over every pier the road has room to step aside: a refuge, or on the great bridge by turns a sentry turret upon a corbel. Spouts carry off the rain, corbels bear the course under the parapet, and in the parapet merlons guard the archers while crenels and loops let them see. Over the great rift a keep closes the middle and gatehouses the ends; their towers are hollow, with a stair that winds up to the wall-walk and windows that follow it, and walls run along the rim, turned to where the land lies. `gatesIn` tells which passages a portcullis closes. `masonryPlan` lists all of it as parts, for the picture and the feet alike, and `wards` are the hollow towers, for the light that falls into them. */
import { hurried, type Patient } from '../../math/patience.ts';
import { abutmentParts, approachParts, landWithin } from './bridge-approach.ts';
import { type Gate, gatesOf } from './bridge-gates.ts';
import { type Bridge, deckAt } from './bridge-levels.ts';
import { type Flat, FULL_TURN, type Opening, type Part, prism, rectangle, roundPlan, type Seen, type Spot, type Stair, type Stone, turnBetween, turned } from './bridge-parts.ts';

export const MASONRY = {
  road: { thick: 0.42, piece: 5, kerb: { wide: 0.24, tall: 0.14 } },
  parapet: { tall: 1.05, thick: 0.55, merlon: { bedded: 0.01, proud: 0.004, every: 2.3, share: 0.66, tall: 0.95, coping: 0.3, over: 0.07, loop: { half: 0.07, tall: 0.62 } } },
  arch: { ring: 0.85, proud: 0.14, fill: 0.35, voussoir: 1.15, rises: 0.95, keystone: 0.3 },
  course: { tall: 0.34, out: 0.24, corbel: { every: 1.55, half: 0.2, tall: 0.62 } },
  spout: { half: 0.13, out: 0.62, under: 1 },
  pier: { point: 0.42, stages: [0.46, 0.3, 0.24], ledge: 0.9, draws: 0.07, impost: 0.55 },
  refuge: { half: 2.3, out: 1.9, corbel: 3.4 },
  turret: { wall: 0.45, tall: 5.4, roof: 5.6, corbel: 7.5, door: { half: 0.5, tall: 2.25 }, cuts: 0.85 },
  crown: { floor: 0.6, lip: 0.06, deep: 1.9, out: 1.2, parapet: 0.55, corbel: { every: 1.15, tall: 1.25, half: 0.2 }, headroom: 2.5 },
  stair: { rise: 0.19, going: 0.36, thick: 0.34, curb: 0.55 },
  window: { every: 1.35, over: 1, tall: 2.3, outside: 0.33, inside: 0.72 },
  door: { half: 0.62, tall: 2.35 },
  sides: { great: 40, small: 20 },
  proud: 0.03,
  stone: { bay: 11, pier: 1.7, widens: 0.35, foot: 1.5, turret: 1.7 },
  fortress: {
    bay: 27, pier: 3.8, widens: 0.95, deepest: 118, turret: 2.1,
    keep: { reach: 6.6, wall: 1.7, well: 2.3, tall: 31, over: 19, house: { tall: 4.2, roof: 11 } },
    gate: { reach: 4.7, wall: 1.35, well: 0.42, tall: 21, over: 13, foundation: 22 },
    passage: { springs: 3.5, crown: 7.6, deep: 0.55 },
    curtain: { long: 34, half: 1.5, tall: 7.5, foundation: 24, buttress: 8.5, tower: { reach: 3.5, wall: 0.7, tall: 5.4, roof: 7 }, rise: 0.25, going: 0.32, plinth: { every: 4.25, over: 0.9, buried: 1.2 }, turnsBack: { west: [0.52, 0.1], east: [0.1, 0.1] } },
    lower: { under: 52, tall: 10, opens: 0.74, over: 2.2, half: 3.8 },
    banner: { half: 1.05, from: 0.76, tall: 7.4 },
  },
} as const;

const M = MASONRY;
const F = M.fortress;
const QUARTER = Math.PI / 2;
const SIDES = [-1, 1] as const;

export interface Ward {
  readonly at: Flat;
  readonly low: number;
  readonly tall: number;
  readonly inner: number;
  readonly outer: number;
  readonly openings: readonly Opening[];
}

export interface Bays {
  readonly long: number;
  readonly count: number;
  readonly opens: number;
  readonly rise: number;
  readonly half: number;
}

export interface MasonryPlan {
  readonly parts: readonly Part[];
  readonly wards: readonly Ward[];
  readonly bays: Bays;
}

const gateFronts = ({ long }: Bridge): readonly number[] => SIDES.map((end) => end * (long / 2 - F.gate.reach - 1));

export function gatesIn(bridge: Bridge): readonly Gate[] {
  if (bridge.level.name !== 'fortress') return [];
  const [west, east] = gateFronts(bridge) as [number, number];
  return gatesOf(bridge, [west, 0, east]);
}

interface Site {
  readonly parts: Part[];
  readonly wards: Ward[];
  readonly bridge: Bridge;
}

const LEVELS_OF_STONE: readonly string[] = ['stone', 'fortress'];
export const isMasonry = ({ level }: Bridge): boolean => LEVELS_OF_STONE.includes(level.name);
const outerOf = ({ level }: Bridge): number => level.half + M.parapet.thick;
const deckSlope = (bridge: Bridge, from: number, to: number): number => (deckAt(bridge, to) - deckAt(bridge, from)) / (to - from);
const evenly = (count: number, long: number): readonly number[] => Array.from({ length: count }, (_, index) => ((index + 0.5) * long) / count);
const along = ([x, y, z]: Spot, angle: number, metres: number, aside = 0, over = 0): Spot => [x + Math.cos(angle) * metres - Math.sin(angle) * aside, y + over, z + Math.sin(angle) * metres + Math.cos(angle) * aside];

interface Rampart {
  readonly from: Spot;
  readonly angle: number;
  readonly long: number;
  readonly slope?: number;
  readonly loops?: boolean;
}

function battlement({ parts }: Site, { from, angle, long, slope = 0, loops = true }: Rampart): void {
  const { tall, thick, merlon } = M.parapet;
  const seen: Seen = 'whole';
  const stone = (at: Spot, half: Flat, high: number, made: Stone, more: Partial<Part> = {}): void => void parts.push(prism({ at, plan: turned(rectangle(...half), angle), tall: high, stone: made, seen, slope: slope * Math.cos(angle), ...more } as Parameters<typeof prism>[0]));
  const on = (metres: number, over: number): Spot => along(from, angle, metres, 0, over + slope * metres);
  stone(on(long / 2, 0), [long / 2, thick / 2], tall + merlon.bedded, 'ashlar');
  const deep = thick / 2 + merlon.proud;
  const count = Math.max(1, Math.round(long / merlon.every));
  const half = (long / count) * merlon.share * 0.5;
  evenly(count, long).forEach((metres, index) => {
    const isLooped = loops && index % 2 === 0;
    if (isLooped) {
      const jamb = (half - merlon.loop.half) / 2;
      SIDES.forEach((side) => stone(on(metres + side * (merlon.loop.half + jamb), tall), [jamb, deep], merlon.loop.tall, 'ashlar', { showsTop: false }));
      stone(on(metres, tall + merlon.loop.tall), [half, deep], merlon.tall - merlon.loop.tall, 'ashlar', { showsUnder: true, showsTop: false });
    } else stone(on(metres, tall), [half, deep], merlon.tall, 'ashlar', { showsTop: false });
    stone(on(metres, tall + merlon.tall), [half + merlon.over, thick / 2 + merlon.over], merlon.coping, 'dressed', { grows: [1, 0.3], showsUnder: true });
  });
}

function roundBattlement({ parts }: Site, [x, z]: Flat, level: number, radius: number): void {
  const { tall, thick, merlon } = M.parapet;
  const count = Math.max(6, Math.round((FULL_TURN * radius) / merlon.every));
  const half = ((Math.PI * radius) / count) * merlon.share;
  parts.push({ shape: 'tube', stone: 'ashlar', seen: 'whole', at: [x, z], low: level, tall, outer: [radius, radius], inner: radius - thick, openings: [], sides: M.sides.great });
  evenly(count, FULL_TURN).forEach((angle) => {
    const at = along([x, level + tall, z], angle, radius - thick / 2);
    parts.push(prism({ at, plan: turned(rectangle(thick / 2, half), angle), tall: merlon.tall, stone: 'ashlar', seen: 'whole' }));
    parts.push(prism({ at: [at[0], at[1] + merlon.tall, at[2]], plan: turned(rectangle(thick / 2 + merlon.over, half + merlon.over), angle), tall: merlon.coping, grows: [1, 0.3], stone: 'dressed', seen: 'detail', showsUnder: true }));
  });
}

function cone({ parts }: Site, [x, z]: Flat, low: number, radius: number, tall: number): void {
  parts.push(prism({ at: [x, low, z], plan: roundPlan(radius, M.sides.small), tall: tall * 0.3, grows: [1, 0.6], stone: 'slate', seen: 'whole', isRound: true, showsUnder: true }));
  parts.push(prism({ at: [x, low + tall * 0.3, z], plan: roundPlan(radius * 0.6, M.sides.small), tall: tall * 0.7, grows: [1, 0.02], stone: 'slate', seen: 'whole', isRound: true }));
  parts.push(prism({ at: [x, low + tall - 0.2, z], plan: roundPlan(0.07, 6), tall: 1.7, grows: [1, 0.3], stone: 'gold', seen: 'detail', isRound: true, isSoft: true }));
}

function viaduct({ parts, bridge }: Site, count: number, pier: number, widens: number, footAt: (front: number) => number): { readonly piers: readonly number[]; readonly bays: Bays } {
  const { long } = bridge;
  const bay = long / count;
  const outer = outerOf(bridge);
  const opens = (bay - pier) / 2;
  const rise = opens * M.arch.rises;
  const fillAt = (front: number): number => deckAt(bridge, front) - M.arch.fill;
  const crownAt = (middle: number): number => fillAt(middle) - M.arch.ring - 0.1;
  const middles = Array.from({ length: count }, (_, index) => (index + 0.5) * bay - long / 2);
  middles.forEach((middle) => {
    const at: Spot = [middle, crownAt(middle) - rise, 0];
    parts.push({ shape: 'arch', stone: 'ashlar', seen: 'whole', at, runs: 'ahead', opens, crown: rise, wide: bay / 2, half: outer, topAt: (x) => fillAt(middle + x), voussoirs: 2 * Math.round((Math.PI * opens) / M.arch.voussoir / 2) + 1 });
    const { half, out, under } = M.spout;
    SIDES.forEach((side) => parts.push(prism({ at: [middle, fillAt(middle) - under, side * (outer + out / 2)], plan: rectangle(half, out), tall: 2 * half, stone: 'dressed', seen: 'fine', showsUnder: true })));
  });
  const piers = Array.from({ length: count + 1 }, (_, index) => index * bay - long / 2);
  piers.forEach((front, index) => {
    const beside = [middles[index - 1], middles[index]].filter((middle) => middle !== undefined);
    const [springs, highest] = [Math.min(...beside.map((middle) => crownAt(middle) - rise)), Math.max(...beside.map((middle) => crownAt(middle) - rise))];
    const low = Math.min(springs - 1, footAt(front));
    const deep = springs - M.pier.impost / 2 - low;
    const point = pier * M.pier.point;
    const plan: readonly Flat[] = [[pier / 2, outer], [0, outer + point], [-pier / 2, outer], [-pier / 2, -outer], [0, -outer - point], [pier / 2, -outer]];
    const widest = widens * Math.min(1, deep / 60);
    const wideAt = (share: number): number => 1 + widest * (1 - share) ** 1.4;
    const isStaged = deep > 30;
    let from = 0;
    (isStaged ? M.pier.stages : [1]).forEach((share, stage) => {
      const draws = isStaged && stage < 2 ? M.pier.draws : 0;
      const [bottom, top] = [wideAt(from), wideAt(from + share) + draws];
      parts.push(prism({ at: [front, low + deep * from, 0], plan, tall: deep * share, grows: [Math.max(bottom, top), top], stone: stage === 0 ? 'bossed' : 'ashlar', seen: 'whole' }));
      if (draws) parts.push(prism({ at: [front, low + deep * (from + share), 0], plan, tall: M.pier.ledge, grows: [top + 0.03, top - draws], stone: 'dressed', seen: 'whole', showsUnder: true }));
      from += share;
    });
    parts.push(prism({ at: [front, springs - M.pier.impost, 0], plan, tall: M.pier.impost + highest - springs, grows: [1.02, 1.08], stone: 'dressed', seen: 'whole', showsUnder: true }));
    parts.push(prism({ at: [front, springs, 0], plan: [[pier * 0.3, outer], [0, outer + point], [-pier * 0.3, outer], [-pier * 0.3, -outer], [0, -outer - point], [pier * 0.3, -outer]], tall: fillAt(front) - springs, stone: 'bossed', seen: 'whole' }));
  });
  return { piers, bays: { long: bay, count, opens, rise, half: outer } };
}

type Cut = readonly [from: number, to: number];

function openStretches([from, to]: Cut, cuts: readonly Cut[]): readonly Cut[] {
  return cuts.reduce<readonly Cut[]>((left, [low, high]) => left.flatMap(([a, b]): readonly Cut[] => (high <= a || low >= b ? [[a, b]] : ([[a, low], [high, b]] as const).filter(([start, end]) => end - start > 0.3))), [[from, to]]);
}

function roadway(site: Site, cuts: readonly Cut[]): void {
  const { parts, bridge } = site;
  const { long, level: { half } } = bridge;
  const { road, course, parapet } = M;
  const outer = outerOf(bridge);
  const pieces = Math.ceil(long / road.piece);
  evenly(pieces, long).forEach((metres) => {
    const [from, to] = [metres - long / 2 - long / pieces / 2, metres - long / 2 + long / pieces / 2];
    const [middle, reach] = [(from + to) / 2, (to - from) / 2];
    const slope = deckSlope(bridge, from, to);
    const level = (deckAt(bridge, from) + deckAt(bridge, to)) / 2;
    parts.push(prism({ at: [middle, level - road.thick, 0], plan: rectangle(reach, half), tall: road.thick, slope, stone: 'paving', seen: 'whole' }));
    SIDES.forEach((side) => {
      parts.push(prism({ at: [middle, level - road.thick, side * (half + parapet.thick / 2)], plan: rectangle(reach, parapet.thick / 2), tall: road.thick, slope, stone: 'ashlar', seen: 'whole' }));
      parts.push(prism({ at: [middle, level - road.thick - course.tall, side * outer], plan: rectangle(reach, course.out), tall: course.tall, slope, stone: 'dressed', seen: 'whole', showsUnder: true, bevel: 0.08 }));
    });
    openStretches([from, to], cuts).forEach(([a, b]) => SIDES.forEach((side) => {
      battlement(site, { from: [a, deckAt(bridge, a), side * (half + parapet.thick / 2)], angle: 0, long: b - a, slope });
      parts.push(prism({ at: [(a + b) / 2, deckAt(bridge, (a + b) / 2) - 0.05, side * (half - road.kerb.wide / 2)], plan: rectangle((b - a) / 2, road.kerb.wide / 2), tall: road.kerb.tall + 0.05, slope, stone: 'dressed', seen: 'fine', bevel: 0.04 }));
    }));
  });
  const { every, half: thin, tall } = course.corbel;
  evenly(Math.round(long / every), long).map((metres) => metres - long / 2).filter((front) => !cuts.some(([from, to]) => front > from && front < to)).forEach((front) => SIDES.forEach((side) => {
    parts.push(prism({ at: [front, deckAt(bridge, front) - road.thick - course.tall - tall, side * outer], plan: rectangle(thin, course.out * 1.1), tall, grows: [0.45, 1], stone: 'dressed', seen: 'fine', showsUnder: true }));
  }));
}

function refuge(site: Site, front: number, side: number): void {
  const { parts, bridge } = site;
  const { half, out, corbel } = M.refuge;
  const { half: road } = bridge.level;
  const level = deckAt(bridge, front);
  const middle = road + out / 2;
  const plan = ([[half, -out / 2], [half * 0.62, out / 2 + 0.3], [-half * 0.62, out / 2 + 0.3], [-half, -out / 2]] as const).map(([x, z]): Flat => [x, side * z]);
  parts.push(prism({ at: [front, level - M.road.thick, side * middle], plan, tall: M.road.thick + M.proud, stone: 'paving', seen: 'whole' }));
  parts.push(prism({ at: [front, level - M.road.thick - corbel, side * middle], plan, tall: corbel + M.proud, grows: [0.12, 1.06], stone: 'dressed', seen: 'whole', showsUnder: true }));
  parts.push(prism({ at: [front, level, side * (road + out - 0.35)], plan: rectangle(half * 0.55, 0.24), tall: 0.46, stone: 'dressed', seen: 'fine', bevel: 0.05 }));
  const corners = plan.map(([x, z]): Flat => [front + x * 0.94, side * middle + z]);
  corners.slice(1).forEach(([bx, bz], index) => {
    const [ax, az] = corners[index]!;
    battlement(site, { from: [ax, level, az], angle: Math.atan2(bz - az, bx - ax), long: Math.hypot(bx - ax, bz - az), loops: false });
  });
}

function turret(site: Site, front: number, side: number, reach: number): void {
  const { parts, bridge } = site;
  const { wall, tall, roof, corbel, door } = M.turret;
  const level = deckAt(bridge, front);
  const at: Flat = [front, side * (bridge.level.half + reach + 0.25)];
  const toRoad = -side * QUARTER;
  const openings: readonly Opening[] = [
    { angle: toRoad, low: level, tall: door.tall, outside: door.half, inside: door.half },
    ...[-1.9, 0, 1.9].map((turn): Opening => ({ angle: toRoad + Math.PI + turn * 0.62, low: level + 1.25, tall: 1.35, outside: 0.13, inside: 0.36 })),
    ...[-1, 1].map((turn): Opening => ({ angle: toRoad + Math.PI + turn * 0.6, low: level + 3.5, tall: 0.95, outside: 0.15, inside: 0.3 })),
  ];
  parts.push({ shape: 'tube', stone: 'ashlar', seen: 'whole', at, low: level, tall, outer: [reach, reach], inner: reach - wall, openings, sides: M.sides.small });
  parts.push({ shape: 'floor', stone: 'paving', seen: 'whole', at, top: level + M.proud, thick: M.road.thick, outer: reach });
  parts.push(prism({ at: [at[0], level - M.road.thick - 0.5, at[1]], plan: roundPlan(reach, M.sides.small), tall: 0.52, grows: [1.02, 1.1], stone: 'dressed', seen: 'whole', isRound: true, showsUnder: true }));
  parts.push(prism({ at: [at[0], level - M.road.thick - 0.5 - corbel, at[1]], plan: roundPlan(reach, M.sides.small), tall: corbel, grows: [0.08, 1.02], stone: 'ashlar', seen: 'whole', isRound: true, showsUnder: true }));
  parts.push(prism({ at: [at[0], level + tall - 0.3, at[1]], plan: roundPlan(reach, M.sides.small), tall: 0.36, grows: [1.04, 1.12], stone: 'dressed', seen: 'whole', isRound: true, showsUnder: true }));
  cone(site, at, level + tall, reach * 1.24, roof);
}

interface TowerWish {
  readonly at: Flat;
  readonly level: number;
  readonly reach: number;
  readonly wall: number;
  readonly well: number;
  readonly tall: number;
  readonly toRoad: number;
  readonly shut: (angle: number, over: number) => boolean;
}

function windingTower(site: Site, { at, level, reach, wall, well, tall, toRoad, shut }: TowerWish): number {
  const { parts, wards } = site;
  const { stair: S, window: W, crown: C, door: D } = M;
  const seen: Seen = 'inside';
  const inner = reach - wall;
  const tower = wards.length + 1;
  const steps = Math.round(tall / S.rise);
  const rise = (tall - M.proud) / steps;
  const perTurn = Math.round((FULL_TURN * (well + inner)) / 2 / S.going);
  const stair: Stair = { shape: 'stair', stone: 'dressed', seen, tower, at, low: level, inner: well, outer: inner + 0.05, from: toRoad + 0.45, steps, perTurn, rise, thick: S.thick };
  const climbs = (turn: number): number => (turn / FULL_TURN) * perTurn * rise;
  const windows = Array.from({ length: Math.ceil(((steps / perTurn) * FULL_TURN) / W.every) }, (_, index): Opening => ({ angle: stair.from + (index + 0.7) * W.every, low: level + climbs((index + 0.7) * W.every) + W.over, tall: W.tall, outside: W.outside, inside: W.inside }))
    .filter(({ angle, low }) => low + W.tall < level + tall - C.deep && !shut(angle, low - level));
  const openings = [{ angle: toRoad, low: level, tall: D.tall, outside: D.half, inside: D.half + 0.1 }, ...windows];
  wards.push({ at, low: level, tall, inner, outer: reach, openings });
  parts.push({ shape: 'tube', stone: 'ashlar', seen: 'whole', tower, at, low: level, tall: tall - C.floor / 2, outer: [reach * 1.02, reach], inner, openings, sides: M.sides.great });
  parts.push({ shape: 'floor', stone: 'paving', seen: 'whole', tower, at, top: level + M.proud, thick: 0.6, outer: reach });
  parts.push(stair);
  if (well < 1) parts.push(prism({ at: [at[0], level, at[1]], plan: roundPlan(well + 0.02, 12), tall: tall + 1.2, stone: 'dressed', seen, tower, isRound: true }));
  else parts.push({ ...stair, inner: well - 0.24, outer: well + 0.02, low: level + S.curb, thick: S.curb + S.thick });
  const sweep = ((Math.ceil(C.headroom / rise) - 0.5) / perTurn) * FULL_TURN;
  const top = level + tall;
  const crown = reach + C.out;
  parts.push({ shape: 'floor', stone: 'paving', seen: 'whole', over: tower, at, top, thick: C.floor, outer: crown - 0.05, gap: { from: stair.from + ((steps - 0.5) / perTurn) * FULL_TURN - sweep, sweep, inner: well, outer: inner - C.lip } });
  evenly(Math.round((FULL_TURN * reach) / C.corbel.every), FULL_TURN).forEach((angle) => {
    const { half, tall: high } = C.corbel;
    const [x, y, z] = along([at[0], top - C.floor - high, at[1]], angle, reach + C.out / 2 - 0.15);
    parts.push(prism({ at: [x, y, z], plan: turned(rectangle(C.out / 2 + 0.1, half), angle), tall: high, grows: [0.25, 1], stone: 'dressed', seen: 'detail', showsUnder: true }));
  });
  parts.push(prism({ at: [at[0], top - C.corbel.tall - 1.15, at[1]], plan: roundPlan(reach, M.sides.great), tall: 0.3, grows: [1.01, 1.04], stone: 'dressed', seen: 'whole', isRound: true, isSoft: true, showsUnder: true, bore: (inner + reach) / 2 / reach }));
  roundBattlement(site, at, top, crown);
  return top;
}

function foundation({ parts }: Site, [x, z]: Flat, level: number, reach: number, deep: number): void {
  const isHigh = deep > 60;
  const [low, middle] = [level - deep, level - deep * (isHigh ? 0.42 : 0.5)];
  const plan = roundPlan(reach, M.sides.great);
  const wide = isHigh ? 1.42 : 1.2;
  parts.push(prism({ at: [x, low, z], plan, tall: middle - low, grows: [wide, 1.13], stone: 'bossed', seen: 'whole', isRound: true }));
  parts.push(prism({ at: [x, middle, z], plan, tall: 0.9, grows: [1.16, 1.09], stone: 'dressed', seen: 'whole', isRound: true, showsUnder: true }));
  parts.push(prism({ at: [x, middle + 0.9, z], plan, tall: level - 0.9 - middle - 0.35, grows: [1.09, 1.03], stone: 'ashlar', seen: 'whole', isRound: true }));
  parts.push(prism({ at: [x, level - 0.4, z], plan, tall: 0.36, grows: [1.06, 1.1], stone: 'dressed', seen: 'whole', isRound: true, showsUnder: true }));
}

interface GateWish {
  readonly front: number;
  readonly reach: number;
  readonly wall: number;
  readonly well: number;
  readonly tall: number;
  readonly over: number;
  readonly deep: number;
  readonly hasHouse: boolean;
}

const gateAside = (half: number, reach: number): number => half + reach - 0.25;

function passage({ parts }: Site, half: number, level: number, { front, reach, over }: GateWish): void {
  const { springs, crown, deep } = F.passage;
  const thick = reach * deep;
  const opens = half + 0.1;
  parts.push({ shape: 'arch', stone: 'ashlar', seen: 'whole', at: [front, level + springs, 0], runs: 'aside', opens, crown: crown - springs, wide: opens + 0.55, half: thick, topAt: () => level + over, voussoirs: 2 * Math.round((Math.PI * opens) / M.arch.voussoir / 2) + 1 });
  parts.push(prism({ at: [front, level + over - 0.9, 0], plan: rectangle(thick + 0.2, half + 0.6), tall: 0.36, stone: 'dressed', seen: 'whole', showsUnder: true, bevel: 0.08 }));
}

function gatehouse(site: Site, wish: GateWish): void {
  const { parts, bridge } = site;
  const { half } = bridge.level;
  const { front, reach, wall, well, tall, over, deep, hasHouse } = wish;
  const level = deckAt(bridge, front);
  const aside = gateAside(half, reach);
  SIDES.forEach((side) => {
    const at: Flat = [front, side * aside];
    const toRoad = -side * QUARTER;
    const isShut = (angle: number, high: number): boolean => (turnBetween(angle, toRoad) < 0.85 && high < over + 1) || (!hasHouse && turnBetween(angle, toRoad + Math.PI) < 0.6 && high < F.curtain.tall + 6);
    foundation(site, at, level, reach, deep);
    const top = windingTower(site, { at, level, reach, wall, well, tall, toRoad, shut: isShut });
    const { half: wide, from, tall: hangs } = F.banner;
    SIDES.forEach((face) => {
      const angle = face > 0 ? -side * 0.35 : Math.PI + side * 0.35;
      const [x, y, z] = along([at[0], level + tall * from - hangs, at[1]], angle, reach + 0.3);
      parts.push(prism({ at: [x, y, z], plan: turned(rectangle(0.12, wide), angle), tall: hangs, stone: 'banner', seen: 'whole', isSoft: true }));
      parts.push(prism({ at: [x, y + hangs, z], plan: turned(rectangle(0.045, wide + 0.18), angle), tall: 0.09, stone: 'gold', seen: 'detail', isSoft: true, showsUnder: true }));
    });
    if (!hasHouse) return;
    const { house } = F.keep;
    const inner = reach - wall;
    const openings = Array.from({ length: 6 }, (_, index): Opening => (index === 0 ? { angle: toRoad, low: top + M.proud, tall: M.door.tall, outside: M.door.half, inside: M.door.half } : { angle: toRoad + (index * FULL_TURN) / 6, low: top + 1.2, tall: 1.9, outside: 0.3, inside: 0.5 }));
    parts.push({ shape: 'tube', stone: 'ashlar', seen: 'whole', at, low: top, tall: house.tall, outer: [inner + 0.5, inner + 0.5], inner, openings, sides: M.sides.great });
    parts.push(prism({ at: [at[0], top + house.tall - 0.3, at[1]], plan: roundPlan(inner + 0.5, M.sides.great), tall: 0.34, grows: [1.03, 1.08], stone: 'dressed', seen: 'whole', isRound: true, isSoft: true, showsUnder: true }));
    cone(site, at, top + house.tall, inner + 1.15, house.roof);
  });
  passage(site, half, level, wish);
  SIDES.forEach((face) => battlement(site, { from: [front + face * (reach * F.passage.deep - M.parapet.thick / 2), level + over, -half - 0.5], angle: QUARTER, long: 2 * half + 1 }));
}

function curtain(site: Site, end: number, side: number, front: number): void {
  const { parts, bridge } = site;
  const { long, half, tall, foundation: deep, buttress, tower, rise, going, plinth, turnsBack } = F.curtain;
  const level = deckAt(bridge, front);
  const back = turnsBack[end < 0 ? 'west' : 'east'][side < 0 ? 0 : 1];
  const angle = side * (QUARTER - end * back);
  const landward = end * side;
  const from: Spot = [front, level, side * (gateAside(bridge.level.half, F.gate.reach) + F.gate.reach * 0.9)];
  const onLand = (aside: number): number => -landward * aside;
  const wall = (metres: number, aside: number, low: number, plan: Flat, high: number, stone: Stone, more: Partial<Parameters<typeof prism>[0]> = {}): void => void parts.push(prism({ at: along(from, angle, metres, onLand(aside), low), plan: turned(rectangle(...plan), angle), tall: high, stone, seen: 'whole', ...more }));
  const landFor = (metres: number, aside: number, plan: Flat): readonly [lowest: number, highest: number] => {
    const [x, , z] = along(from, angle, metres, onLand(aside));
    return landWithin(bridge, turned(rectangle(...plan), angle).map(([ahead, beside]): Flat => [x + ahead, z + beside])).map((height) => height - level) as unknown as readonly [number, number];
  };
  wall(long / 2, 0, -deep, [long / 2, half], deep + tall, 'ashlar');
  const pieces = Math.round(long / plinth.every);
  evenly(pieces, long).forEach((metres) => {
    const plan: Flat = [long / pieces / 2, half + 0.45];
    const [lowest, highest] = landFor(metres, 0, plan);
    const [low, top] = [lowest - plinth.buried, Math.min(highest + plinth.over, tall / 2)];
    wall(metres, 0, low, plan, top - low, 'bossed');
    wall(metres, 0, top, plan, 0.5, 'dressed', { grows: [1, 0.79] });
  });
  wall(long / 2, 0, tall - 0.55, [long / 2, half + 0.16], 0.36, 'dressed', { showsUnder: true, bevel: 0.08 });
  evenly(Math.floor(long / buttress), long).forEach((metres) => {
    wall(metres, -half - 0.5, -deep, [0.85, 0.75], deep + tall * 0.66, 'bossed');
    wall(metres, -half - 0.5, tall * 0.66, [0.85, 0.75], 1.3, 'dressed', { grows: [1.04, 0.25], showsUnder: true });
  });
  const parapet = (aside: number, start: number): void => battlement(site, { from: along(from, angle, start, onLand(aside), tall), angle, long: long - start - tower.reach * 0.8 });
  parapet(-half + M.parapet.thick / 2, 0);
  parapet(half - M.parapet.thick / 2, 2.6);
  const isAboveLand = (step: number): boolean => tall - step * rise > landFor(1.4 + step * going, half + 0.95, [going / 2, 0.9])[0];
  for (let step = 1; 1.4 + step * going < long - tower.reach && isAboveLand(step); step++) wall(1.4 + step * going, half + 0.95, -deep / 2, [going / 2, 0.9], deep / 2 + tall - (step - 1) * rise, 'dressed', { seen: 'fine' });
  wall(0.88, half + 0.95, -deep / 2, [0.68, 0.9], deep / 2 + tall, 'ashlar');
  const last = along(from, angle, long);
  const at: Flat = [last[0], last[2]];
  const floor = level + tall;
  const openings: readonly Opening[] = [{ angle: angle + Math.PI, low: floor, tall: M.door.tall, outside: 0.5, inside: 0.55 }, ...[-1.4, 0, 1.4].map((turn): Opening => ({ angle: angle + turn, low: floor + 1.2, tall: 1.6, outside: 0.2, inside: 0.5 }))];
  parts.push(prism({ at: [at[0], level - deep, at[1]], plan: roundPlan(tower.reach, M.sides.small), tall: deep + tall - 0.4, grows: [1.24, 1], stone: 'bossed', seen: 'whole', isRound: true }));
  parts.push({ shape: 'floor', stone: 'paving', seen: 'whole', at, top: floor + M.proud, thick: 0.45, outer: tower.reach });
  parts.push({ shape: 'tube', stone: 'ashlar', seen: 'whole', at, low: floor, tall: tower.tall, outer: [tower.reach, tower.reach], inner: tower.reach - tower.wall, openings, sides: M.sides.small });
  parts.push(prism({ at: [at[0], floor + tower.tall - 0.34, at[1]], plan: roundPlan(tower.reach, M.sides.small), tall: 0.38, grows: [1.03, 1.1], stone: 'dressed', seen: 'whole', isRound: true, isSoft: true, showsUnder: true }));
  cone(site, at, floor + tower.tall, tower.reach * 1.2, tower.roof);
}

function lowerArches({ parts, bridge }: Site, piers: readonly number[], bay: number): void {
  const { under, tall, opens, over, half } = F.lower;
  piers.slice(2, -3).forEach((from) => {
    const middle = from + bay / 2;
    const low = deckAt(bridge, middle) - under;
    parts.push({ shape: 'arch', stone: 'ashlar', seen: 'whole', at: [middle, low, 0], runs: 'ahead', opens: (bay / 2) * opens, crown: tall, wide: bay / 2, half, topAt: () => low + tall + over, voussoirs: 15 });
    parts.push(prism({ at: [middle, low + tall + over, 0], plan: rectangle(bay / 2, half + 0.2), tall: 0.35, stone: 'dressed', seen: 'whole', showsUnder: true, bevel: 0.08 }));
  });
}

function* fortressPatiently(site: Site): Patient<Bays> {
  const { bridge, parts } = site;
  const { long, deep } = bridge;
  const count = Math.max(4, 2 * Math.round(long / F.bay / 2));
  const { piers, bays } = viaduct(site, count, F.pier, F.widens, (front) => -Math.min(F.deepest, deep * Math.min(1, 0.12 + 3.2 * (1 - Math.abs(2 * front) / long))));
  const ends = gateFronts(bridge);
  const cutBy = (front: number, reach: number): Cut => [front - reach * F.passage.deep, front + reach * F.passage.deep];
  const isFree = (front: number): boolean => Math.abs(front) > F.keep.reach * 2 && ends.every((end) => Math.abs(front - end) > F.gate.reach * 2.4);
  const standing = piers.filter(isFree);
  const hasTurret = (front: number): boolean => piers.indexOf(front) % 2 === 1;
  roadway(site, [cutBy(0, F.keep.reach), ...ends.map((end) => cutBy(end, F.gate.reach)), ...standing.map((front): Cut => (hasTurret(front) ? [front - M.turret.cuts, front + M.turret.cuts] : [front - M.refuge.half, front + M.refuge.half]))]);
  yield;
  standing.forEach((front) => SIDES.forEach((side) => (hasTurret(front) ? turret(site, front, side, F.turret) : refuge(site, front, side))));
  lowerArches(site, piers, bays.long);
  yield;
  gatehouse(site, { front: 0, ...F.keep, deep: Math.min(F.deepest, deep), hasHouse: true });
  yield;
  ends.forEach((front) => gatehouse(site, { front, ...F.gate, deep: F.gate.foundation, hasHouse: false }));
  for (const [index, end] of SIDES.entries()) {
    yield;
    parts.push(...abutmentParts(bridge, end, outerOf(bridge) - 0.05, M.road.thick), ...approachParts(bridge, end));
    for (const side of SIDES) {
      yield;
      curtain(site, end, side, ends[index]!);
    }
  }
  return bays;
}

function crossing(site: Site): Bays {
  const { bridge, parts } = site;
  const { long, deep } = bridge;
  const { bay, pier, widens, foot, turret: reach } = M.stone;
  const { piers, bays } = viaduct(site, Math.max(2, Math.round(long / bay)), pier, widens, (front) => -deep * Math.min(1, 6 * (1 - Math.abs(2 * front) / long)) - foot);
  const ends = SIDES.map((end) => end * (long / 2 - reach - 0.3));
  const standing = piers.slice(1, -1).filter((front) => ends.every((end) => Math.abs(front - end) > M.refuge.half + reach));
  roadway(site, [...ends.map((front): Cut => [front - M.turret.cuts, front + M.turret.cuts]), ...standing.map((front): Cut => [front - M.refuge.half, front + M.refuge.half])]);
  standing.forEach((front) => SIDES.forEach((side) => refuge(site, front, side)));
  ends.forEach((front) => SIDES.forEach((side) => turret(site, front, side, reach)));
  SIDES.forEach((end) => parts.push(...approachParts(bridge, end)));
  return bays;
}

export function* masonryPlanPatiently(bridge: Bridge): Patient<MasonryPlan> {
  const site: Site = { parts: [], wards: [], bridge };
  const bays = bridge.level.name === 'fortress' ? yield* fortressPatiently(site) : crossing(site);
  return { parts: site.parts, wards: site.wards, bays };
}

export const masonryPlan = (bridge: Bridge): MasonryPlan => hurried(masonryPlanPatiently(bridge));
