/** @central Everything that lives in the caves, and no two caves share it. MOSS_IN says how the moss of each cave glows: sparse torches along the way, white walls dotted with it all around, or walls that are nothing but light. GROWTH says what grows there, CREATURES what moves there, and CLIMBERS how many lizards walk the round walls and the roof of the dark bore. The way through every cave stays open, and nothing hangs low over it. CAVE_WILD is the knob for how far each plant strays from its kind: lean, twist, uneven growth and a slow warp, over a few different bodies. Every place to rest has a warm lantern plant, stone seats and a soft ring of moss, a step aside from the way. CAVE_WALLS_AND_ROOFS says how much rock the foot of each plant takes, on the floor as on the walls and the roofs: points of stone may grow together at their base as real ones do, but none stands in another. */
import { type Accepting, movedAccepting, takesSitter } from '../../mappings/levels/index.ts';
import { CAVE_MOUTH } from './cave-mouth.ts';
import { apartIn, type BiomeRules } from '../placement-rules.ts';
import { createSpacing, type PlantRoom, roomGrown } from '../plant-spacing.ts';
import { diceOf } from '../sanctuary-plan.ts';
import { linearOf, type Colour } from '../colour.ts';
import { caveFloorAt, caveRoofAt, type CaveFloor } from './cave-floor.ts';
import { CHAMBERS, type ChamberLook, chamberNamed, paintsAt, REST_NEON, type ClimateName } from './cave-look.ts';
import { type CavePlace, type CavePlan, type CaveTunnel, lookOf, metresToAxis, metresToWay, type Spot, spotIn, wayPoints } from './cave-plan.ts';
import { CAVE_ROCK, type CaveShape } from './cave-shape.ts';
import { MEDUSA_TOWER, medusasOf } from './medusa-tower.ts';

type Dice = () => number;
type Range = readonly [low: number, high: number];

export const CAVE_MOSS = {
  seed: 41,
  everyMetres: 6,
  low: 0.9,
  high: 2.3,
  patch: [0.75, 1.25],
  power: 2.4,
  pathPower: 1.35,
  restPower: 5,
  restTorches: 5,
  restReach: [0.8, 1.5],
  restWallPower: 1.3,
  keepsFromGallery: 8,
  tries: 6,
} as const;

interface MossGrowth {
  readonly count: number;
  readonly reach: Range;
  readonly power: Range;
  readonly rises: Range;
  readonly halos: number;
}

export const MOSS_IN: Readonly<Record<ClimateName, MossGrowth>> = {
  mossy: { count: 40, reach: [0.45, 1.8], power: [1.2, 2.2], rises: [-0.35, 0.2], halos: 0.2 },
  lagoon: { count: 15, reach: [0.7, 1.4], power: [3, 4.6], rises: [0, 0.8], halos: 1 },
  thorns: { count: 165, reach: [1.7, 2.9], power: [1.1, 1.9], rises: [-0.42, 0.85], halos: 0.12 },
  painted: { count: 140, reach: [0.9, 2.4], power: [2.6, 4], rises: [0.72, 1.5], halos: 0.4 },
  spores: { count: 96, reach: [0.8, 1.8], power: [2.8, 4.4], rises: [-0.3, 0.75], halos: 0.7 },
  dripping: { count: 40, reach: [0.8, 1.7], power: [1.7, 2.6], rises: [0.02, 0.5], halos: 0.4 },
  frost: { count: 26, reach: [0.8, 1.6], power: [2.6, 3.8], rises: [-0.3, 1.2], halos: 0.6 },
};

export const DOME_WASH = { climate: 'painted', power: 9, off: 5, from: 0.38, rings: [{ rise: -0.32, count: 26 }, { rise: -0.02, count: 26 }, { rise: 0.32, count: 22 }], flowers: { every: 5, power: 2.6, head: 0.7 } } as const;

export interface MossTorch {
  readonly at: Spot;
  readonly out: Spot;
  readonly reach: number;
  readonly power: number;
  readonly colour: Colour;
  readonly depth: number;
  readonly hasHalo: boolean;
}

export const PLANT_KINDS = ['fern', 'reed', 'tendril', 'mushroom', 'crystal', 'frostflower', 'spire', 'bracket', 'cushion', 'liana', 'lantern', 'seat'] as const;
export type PlantKind = (typeof PLANT_KINDS)[number];

export const CAVE_WILD = { amount: 1, bodies: 3, strays: 0.55, lean: 0.24, twist: 1, uneven: 0.24, warp: 0.06, waves: 3.2 } as const;

export type Perch = 'floor' | 'roof' | 'wall';

export interface CavePlant {
  readonly kind: PlantKind;
  readonly at: Spot;
  readonly size: number;
  readonly yaw: number;
  readonly on: Perch;
  readonly along: Spot;
  readonly depth: number;
  readonly phase: number;
}

export const CREATURE_KINDS = ['newt', 'jelly', 'moth'] as const;
export type CreatureKind = (typeof CREATURE_KINDS)[number];

export interface CaveCreature {
  readonly kind: CreatureKind;
  readonly home: Spot;
  readonly out: Spot;
  readonly roams: number;
  readonly size: number;
  readonly pace: number;
  readonly phase: number;
  readonly depth: number;
  readonly swirls?: { readonly orbit: number; readonly pace: number };
}

interface Growth {
  readonly kind: PlantKind;
  readonly perChamber: number;
  readonly perRest: number;
  readonly size: Range;
  readonly on: Perch;
  readonly up?: Range;
}

export const GROWTH: Readonly<Record<ClimateName, readonly Growth[]>> = {
  mossy: [
    { kind: 'fern', perChamber: 26, perRest: 12, size: [0.35, 0.9], on: 'floor' },
    { kind: 'fern', perChamber: 34, perRest: 14, size: [0.25, 0.7], on: 'wall', up: [0.4, 7] },
    { kind: 'tendril', perChamber: 46, perRest: 14, size: [0.6, 1.9], on: 'roof' },
  ],
  lagoon: [
    { kind: 'reed', perChamber: 70, perRest: 14, size: [0.7, 1.9], on: 'floor' },
    { kind: 'bracket', perChamber: 74, perRest: 22, size: [0.35, 1.3], on: 'wall', up: [0.4, 7] },
    { kind: 'tendril', perChamber: 34, perRest: 10, size: [0.9, 2.8], on: 'wall', up: [1, 7] },
    { kind: 'spire', perChamber: 26, perRest: 8, size: [1, 3], on: 'roof' },
  ],
  thorns: [
    { kind: 'spire', perChamber: 118, perRest: 12, size: [2.4, 14], on: 'roof' },
    { kind: 'spire', perChamber: 46, perRest: 6, size: [0.6, 3.6], on: 'floor' },
  ],
  painted: [
    { kind: 'frostflower', perChamber: 420, perRest: 16, size: [0.26, 0.72], on: 'floor' },
    { kind: 'tendril', perChamber: 260, perRest: 14, size: [1.2, 6], on: 'roof' },
  ],
  spores: [
    { kind: 'cushion', perChamber: 1150, perRest: 46, size: [0.5, 1.3], on: 'floor' },
    { kind: 'cushion', perChamber: 150, perRest: 10, size: [0.4, 0.9], on: 'wall', up: [0.3, 3.4] },
    { kind: 'bracket', perChamber: 90, perRest: 12, size: [0.6, 2.2], on: 'wall', up: [2.5, 12] },
  ],
  dripping: [
    { kind: 'liana', perChamber: 230, perRest: 8, size: [4, 17], on: 'roof' },
    { kind: 'bracket', perChamber: 40, perRest: 12, size: [0.5, 1.7], on: 'wall', up: [1, 9] },
  ],
  frost: [
    { kind: 'frostflower', perChamber: 34, perRest: 14, size: [0.26, 0.72], on: 'floor' },
    { kind: 'frostflower', perChamber: 84, perRest: 12, size: [0.26, 0.72], on: 'wall', up: [0.35, 28] },
    { kind: 'crystal', perChamber: 72, perRest: 12, size: [0.3, 1.3], on: 'wall', up: [0.35, 28] },
    { kind: 'spire', perChamber: 30, perRest: 8, size: [0.6, 2.6], on: 'roof' },
  ],
};

export const CREATURES: Readonly<Record<ClimateName, Readonly<Record<CreatureKind, number>>>> = {
  mossy: { newt: 3, jelly: 0, moth: 5 },
  lagoon: { newt: 3, jelly: 7, moth: 0 },
  thorns: { newt: 2, jelly: 0, moth: 10 },
  painted: { newt: 5, jelly: 0, moth: 30 },
  spores: { newt: 5, jelly: 0, moth: 14 },
  dripping: { newt: 0, jelly: 6, moth: 4 },
  frost: { newt: 2, jelly: 0, moth: 4 },
};

export const CLIMBERS = { count: 18, size: [0.36, 0.66], rises: [0.12, 1.5], roams: [0.9, 1.7], pacePerSize: [1.2, 1.8], apart: 2 } as const;

export const PLANTING = {
  seed: 97,
  wall: [0.35, 5.5],
  wallShare: 0.72,
  keepsFromGallery: 5,
  reachesUp: { fern: 0.55, mushroom: 1.1, frostflower: 0.3, crystal: 0.15, cushion: 1.6, tendril: -3 },
  tallBlocks: 1.4,
  blockedRadius: 0.2,
  blockHeight: 3,
  seatRadius: 0.62,
  seatHeight: 0.44,
  seatSoft: 0.5,
  waterGap: 0.1,
  overHead: 3.4,
  overHeadNear: 2.6,
  lianaOverHead: [2.9, 7.5],
  lowSpire: 2.3,
  tries: 14,
  heartClear: 3.4,
  keepsOffMiddle: 10,
  bookClear: 3.4,
  cushion: { apart: 0.36, wide: 0.5, soft: 0.38, clump: 4.5 },
  hangingLights: 7,
  hangingPower: 4.5,
} as const;

export interface CaveLife {
  readonly moss: readonly MossTorch[];
  readonly plants: readonly CavePlant[];
  readonly creatures: readonly CaveCreature[];
}

const between = (dice: Dice, [low, high]: Range): number => low + (high - low) * dice();
const UP: Spot = [0, 1, 0];
const DOWN: Spot = [0, -1, 0];

interface Stretch {
  readonly at: Spot;
  readonly aside: readonly [number, number];
}

function pointAlong({ points }: CaveTunnel, metres: number): Stretch | undefined {
  let left = metres;
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index - 1]!, points[index]!];
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const span = Math.hypot(dx, dz);
    if (left <= span) {
      const share = left / span;
      return { at: [a[0] + dx * share, a[1] + (b[1] - a[1]) * share, a[2] + dz * share], aside: [-dz / span, dx / span] };
    }
    left -= span;
  }
  return undefined;
}

const lengthOf = ({ points }: CaveTunnel): number => points.slice(1).reduce((sum, b, index) => sum + Math.hypot(b[0] - points[index]![0], b[2] - points[index]![2]), 0);

interface Wall {
  readonly at: Spot;
  readonly out: Spot;
}

function wallBeside(shape: CaveShape, from: Spot, way: Spot, farthest: number): Wall | undefined {
  const rockAt = (x: number, y: number, z: number): number => {
    const column = shape.column(x, z);
    return column ? shape.rock(column, y) : 1;
  };
  const spot = (metres: number): Spot => [from[0] + way[0] * metres, from[1] + way[1] * metres, from[2] + way[2] * metres];
  if (rockAt(...from) > 0) return undefined;
  let open = 0;
  for (let metres = 0; metres < farthest; ) {
    const rock = rockAt(...spot(metres));
    if (rock <= 0) {
      open = metres;
      metres += Math.max(0.24, -0.5 * rock);
      continue;
    }
    let shut = metres;
    for (let halving = 0; halving < 5; halving++) {
      const middle = (open + shut) / 2;
      if (rockAt(...spot(middle)) > 0) shut = middle;
      else open = middle;
    }
    const at = spot(shut);
    const e = 0.35;
    const slope: Spot = [rockAt(at[0] - e, at[1], at[2]) - rockAt(at[0] + e, at[1], at[2]), rockAt(at[0], at[1] - e, at[2]) - rockAt(at[0], at[1] + e, at[2]), rockAt(at[0], at[1], at[2] - e) - rockAt(at[0], at[1], at[2] + e)];
    const size = Math.hypot(...slope) || 1;
    return { at, out: [slope[0] / size, slope[1] / size, slope[2] / size] };
  }
  return undefined;
}

function wallOf(shape: CaveShape, place: CavePlace, height: number, rises: Range, dice: Dice): Wall | undefined {
  const { long, radius, along } = place;
  const forth = (dice() * 2 - 1) * (long + 0.55 * radius);
  const isEnd = Math.abs(forth) > long;
  const turn = isEnd || long === 0 ? dice() * 2 * Math.PI : (dice() < 0.5 ? 0 : Math.PI) + (dice() - 0.5) * 0.8;
  const rise = between(dice, rises);
  const flat = Math.cos(rise);
  const [forward, aside] = [Math.sin(turn) * flat, Math.cos(turn) * flat];
  const way: Spot = [along[0] * forward + along[1] * aside, Math.sin(rise), along[1] * forward - along[0] * aside];
  return wallBeside(shape, spotIn(place, Math.max(-long, Math.min(long, forth)), 0, height * 0.38), way, 3 * (radius + height));
}

function mossOn(plan: CavePlan, shape: CaveShape, dice: Dice): MossTorch[] {
  const moss: MossTorch[] = [];
  let side = 1;
  const along = (tunnel: CaveTunnel): void => {
    const metres = lengthOf(tunnel);
    const count = Math.max(1, Math.round(metres / CAVE_MOSS.everyMetres));
    for (let index = 0; index < count; index++) {
      const spot = pointAlong(tunnel, ((index + 0.5) / count) * metres);
      if (!spot || spot.at[2] > plan.gallery[2] - CAVE_MOSS.keepsFromGallery || plan.places.some((place) => metresToAxis(place, spot.at[0], spot.at[2]) < place.radius - 1)) continue;
      const depth = shape.column(spot.at[0], spot.at[2])!.depth;
      for (const turn of [side, -side]) {
        const wall = wallBeside(shape, [spot.at[0], spot.at[1] + between(dice, [CAVE_MOSS.low, CAVE_MOSS.high]), spot.at[2]], [spot.aside[0] * turn, 0, spot.aside[1] * turn], tunnel.width + 3);
        if (!wall) continue;
        side = -turn;
        moss.push({ ...wall, reach: between(dice, CAVE_MOSS.patch), power: CAVE_MOSS.pathPower * (0.8 + 0.4 * dice()), colour: paintsAt(depth).light, depth, hasHalo: true });
        break;
      }
    }
  };
  for (const tunnel of [plan.throat, ...plan.tunnels, plan.hall]) along(tunnel);
  for (const place of plan.places) {
    const look = lookOf(place);
    const grown: MossGrowth = look ? MOSS_IN[look.climate] : { count: CAVE_MOSS.restTorches, reach: CAVE_MOSS.restReach, power: [CAVE_MOSS.restWallPower, CAVE_MOSS.restWallPower], rises: [0, 0.5], halos: 1 };
    for (let index = 0; index < grown.count; index++) {
      let wall: Wall | undefined;
      for (let attempt = 0; attempt < CAVE_MOSS.tries && !wall; attempt++) {
        const found = wallOf(shape, place, look?.height ?? 6, grown.rises, dice);
        if (found && metresToAxis(place, found.at[0], found.at[2]) < place.radius * 1.25) wall = found;
      }
      const depth = place.depth;
      if (wall) moss.push({ ...wall, reach: between(dice, grown.reach), power: between(dice, grown.power), colour: paintsAt(depth).light, depth, hasHalo: index < grown.count * grown.halos });
    }
  }
  return moss.filter(({ at }) => at[2] > CAVE_MOUTH.becomesCave.to);
}

function restIn(plan: CavePlan, floor: CaveFloor, dice: Dice): Pick<CaveLife, 'moss' | 'plants'> {
  const moss: MossTorch[] = [];
  const plants: CavePlant[] = [];
  const warm = linearOf(REST_NEON);
  for (const { at, heart, nook, depth } of plan.places) {
    if (nook === undefined) continue;
    const toward = Math.atan2(at[2] - heart[2], at[0] - heart[0]);
    const spotAt = (angle: number, metres: number): Spot => {
      const [x, z] = [heart[0] + Math.cos(angle) * metres, heart[2] + Math.sin(angle) * metres];
      return [x, caveFloorAt(floor, x, z) ?? heart[1], z];
    };
    const lamp = spotAt(toward + Math.PI, 0.6);
    moss.push({ at: [lamp[0], lamp[1] + 1.6, lamp[2]], out: [0, 1, 0], reach: 0, power: CAVE_MOSS.restPower, colour: warm, depth, hasHalo: true });
    moss.push({ at: lamp, out: [0, 1, 0], reach: 2.6, power: 0.5, colour: warm, depth, hasHalo: false });
    plants.push({ kind: 'lantern', at: lamp, size: 1.7, yaw: toward, on: 'floor', along: UP, depth, phase: dice() });
    for (const share of [-2.3, -1.25, 1.25, 2.3, Math.PI]) {
      const angle = toward + share;
      plants.push({ kind: 'seat', at: spotAt(angle, 2.7), size: 1, yaw: angle, on: 'floor', along: UP, depth, phase: dice() });
    }
  }
  return { moss, plants };
}

function cushionsApart(): (x: number, z: number, radius: number) => boolean {
  const cells = new Map<string, (readonly [number, number, number])[]>();
  return (x, z, radius) => {
    const [column, row] = [Math.floor(x), Math.floor(z)];
    for (let down = -1; down <= 1; down++) for (let across = -1; across <= 1; across++) for (const [ox, oz, other] of cells.get(`${column + across},${row + down}`) ?? []) if (Math.hypot(ox - x, oz - z) < metresApart(cushionOf(radius), cushionOf(other))) return false;
    const own = cells.get(`${column},${row}`);
    if (own) own.push([x, z, radius]);
    else cells.set(`${column},${row}`, [[x, z, radius]]);
    return true;
  };
}

function plantsIn(plan: CavePlan, shape: CaveShape, floor: CaveFloor, dice: Dice): CavePlant[] {
  const plants: CavePlant[] = [];
  const way = wayPoints(plan);
  const isFree = cushionsApart();
  const waves = Array.from({ length: 4 }, () => [dice() * 7, dice() * 7] as const);
  const lushness = (x: number, z: number): number => waves.reduce((sum, [a, b], index) => sum + Math.sin((x * Math.cos(a) + z * Math.sin(a)) / (PLANTING.cushion.clump * (0.5 + index * 0.35)) + b), 0) / 4;
  const stand = (growth: Growth, place: CavePlace, look: ChamberLook): void => {
    const isCushion = growth.kind === 'cushion';
    for (let attempt = 0; attempt < PLANTING.tries; attempt++) {
      const [forth, aside] = [(dice() * 2 - 1) * (place.long + place.radius), (dice() * 2 - 1) * place.radius];
      const [x, , z] = spotIn(place, forth, aside);
      const out = metresToAxis(place, x, z) / place.radius;
      if (out > (growth.on === 'roof' ? 0.86 : 1.02) || (growth.on === 'floor' && !isCushion && out < Math.min(PLANTING.keepsOffMiddle / place.radius, 0.4 + 0.3 * dice()))) continue;
      const [low, high] = [caveFloorAt(floor, x, z), caveRoofAt(floor, x, z)];
      if (low === undefined || high === undefined || high - low < 2) continue;
      const share = dice() ** (isCushion ? 1.7 : growth.kind === 'liana' || growth.kind === 'spire' ? 1 : 2.2);
      let size = Math.min((high - low) * (growth.on === 'roof' ? 0.9 : 0.5), between(() => share, growth.size));
      const [toWay, reach] = [metresToWay(way, x, z), isCushion ? caveCushionReach(size) : size * 0.27];
      if (growth.on === 'floor') {
        const clear = place.nook === undefined ? look.clear : 1.6;
        if (toWay < clear + reach || (place.nook !== undefined && Math.hypot(x - place.heart[0], z - place.heart[2]) < PLANTING.heartClear) || (look.climate === 'frost' && Math.hypot(x - place.at[0], z - place.at[2]) < PLANTING.bookClear)) continue;
        const isWet = place.chamber !== undefined && low < place.at[1] - CAVE_ROCK.waterBelowFloor - PLANTING.waterGap;
        if ((growth.kind === 'reed' ? low > place.at[1] - 0.02 && attempt < PLANTING.tries - 3 : isWet) || (isCushion && (lushness(x, z) < -0.25 - 0.4 * dice() || !isFree(x, z, reach)))) continue;
      } else {
        const room = growth.kind === 'liana' ? between(dice, PLANTING.lianaOverHead) : growth.kind === 'spire' && toWay > look.clear + reach + 0.5 ? 0.25 + 3 * dice() ** 2 : toWay < 3 ? PLANTING.overHead : PLANTING.overHeadNear;
        size = Math.min(size, (high - low - room) / 1.02);
        if (size < growth.size[0] * 0.5) continue;
      }
      const isRoof = growth.on === 'roof';
      plants.push({ kind: growth.kind, at: [x, isRoof ? high + 0.05 : low - 0.04, z], size, yaw: dice() * Math.PI * 2, on: growth.on, along: isRoof ? DOWN : UP, depth: place.depth, phase: dice() });
      return;
    }
  };
  const cling = (growth: Growth, place: CavePlace): void => {
    const forth = (dice() * 2 - 1) * (place.long + 0.4 * place.radius);
    const isRound = place.long === 0 || Math.abs(forth) > place.long;
    const turn = isRound ? dice() * 2 * Math.PI : (dice() < 0.5 ? 0 : Math.PI) + (dice() - 0.5) * 0.9;
    const from = spotIn(place, forth, 0);
    const [low, high] = [caveFloorAt(floor, from[0], from[2]), caveRoofAt(floor, from[0], from[2])];
    if (low === undefined || high === undefined || high - low < 2) return;
    const [least, most] = growth.up ?? PLANTING.wall;
    const up = between(() => dice() ** 1.2, [least, Math.max(least, Math.min(most, (high - low) * PLANTING.wallShare))]);
    const { along } = place;
    const [forward, aside] = [Math.sin(turn), Math.cos(turn)];
    const wall = wallBeside(shape, [from[0], low + up, from[2]], [along[0] * forward + along[1] * aside, 0, along[1] * forward - along[0] * aside], 2.2 * place.radius);
    if (!wall || wall.at[2] > plan.gallery[2] - PLANTING.keepsFromGallery || metresToAxis(place, wall.at[0], wall.at[2]) > place.radius * 1.25) return;
    const { at, out } = wall;
    const rises = PLANTING.reachesUp[growth.kind as keyof typeof PLANTING.reachesUp] ?? 0;
    const lean: Spot = [out[0], out[1] + rises, out[2]];
    const long = Math.hypot(...lean) || 1;
    const size = Math.min((high - low) * 0.4, between(() => dice() ** 1.8, growth.size));
    const sunk = 0.04 + 0.03 * size;
    const isShelf = growth.kind === 'bracket';
    plants.push({ kind: growth.kind, at: [at[0] - out[0] * sunk, at[1] - out[1] * sunk, at[2] - out[2] * sunk], size, yaw: isShelf ? (dice() - 0.5) * 0.7 : dice() * Math.PI * 2, on: 'wall', along: [lean[0] / long, lean[1] / long, lean[2] / long], depth: place.depth, phase: dice() });
  };
  for (const place of plan.places) {
    const looks = place.chamber === undefined ? [CHAMBERS[place.nook!]!, CHAMBERS[place.nook! + 1]!] : [CHAMBERS[place.chamber]!];
    for (const look of looks) {
      for (const growth of GROWTH[look.climate]) {
        const count = place.chamber === undefined ? Math.round(growth.perRest / 2) : growth.perChamber;
        for (let index = 0; index < count; index++) {
          if (growth.on === 'wall') cling(growth, place);
          else stand(growth, place, look);
        }
      }
    }
  }
  return plants;
}

const footOf = (stem: number): PlantRoom => ({ stem, spread: stem, from: 0, to: 1 });

export const CAVE_WALLS_AND_ROOFS: BiomeRules = {
  borders: [],
  elements: {
    spire: { room: footOf(0.05), suits: [] },
    bracket: { room: footOf(0.15), suits: [] },
    crystal: { room: footOf(0.1), suits: [] },
    cushion: { room: footOf(0.32), suits: [] },
    frostflower: { room: footOf(0.06), suits: [] },
    fern: { room: footOf(0.05), suits: [] },
    reed: { room: footOf(0.06), suits: [] },
    tendril: { room: footOf(0.03), suits: [] },
    liana: { room: footOf(0.012), suits: [] },
  },
};

const footRoom = ({ kind, size }: CavePlant): PlantRoom => roomGrown(CAVE_WALLS_AND_ROOFS.elements[kind]!.room, size);

function rootedApart(plants: readonly CavePlant[], keepsFirst: ReadonlySet<CavePlant>): readonly CavePlant[] {
  const spacing = createSpacing();
  const inOrder = [...plants].sort((a, b) => Number(keepsFirst.has(b)) - Number(keepsFirst.has(a)) || footRoom(b).stem - footRoom(a).stem);
  const rooted = new Set(inOrder.filter((plant) => spacing.claims(plant.at, footRoom(plant))));
  return plants.filter((plant) => rooted.has(plant));
}

const litLianas = (plants: readonly CavePlant[]): readonly CavePlant[] => plants.filter(({ kind }) => kind === 'liana').filter((_, index) => index % PLANTING.hangingLights === 0);

const hangingLights = (plants: readonly CavePlant[]): MossTorch[] =>
  litLianas(plants).map(({ at, size, depth }) => ({ at: [at[0], at[1] - size * 0.82, at[2]], out: DOWN, reach: 0, power: PLANTING.hangingPower, colour: paintsAt(depth).light, depth, hasHalo: true }));

function wallWash(shape: CaveShape): MossTorch[] {
  const { climate, power, off, from, rings } = DOME_WASH;
  const place = shape.plan.places.find(({ chamber }) => chamber === chamberNamed(climate))!;
  const { height } = lookOf(place)!;
  const middle = spotIn(place, 0, 0, height * from);
  return rings.flatMap(({ rise, count }, ring) =>
    Array.from({ length: count }, (_, index): MossTorch[] => {
      const angle = ((index + ring / 2) / count) * 2 * Math.PI;
      const wall = wallBeside(shape, middle, [Math.cos(rise) * Math.cos(angle), Math.sin(rise), Math.cos(rise) * Math.sin(angle)], 2 * place.radius);
      if (!wall) return [];
      const { at, out } = wall;
      return [{ at: [at[0] + out[0] * off, at[1] + out[1] * off, at[2] + out[2] * off], out, reach: 0, power, colour: paintsAt(place.depth).light, depth: place.depth, hasHalo: false }];
    }).flat(),
  );
}

const litFlowers = (plants: readonly CavePlant[]): readonly CavePlant[] =>
  plants
    .filter(({ kind, on, depth }) => kind === 'frostflower' && on === 'floor' && depth === chamberNamed(DOME_WASH.climate))
    .filter((_, index) => index % DOME_WASH.flowers.every === 0);

const flowerLights = (plants: readonly CavePlant[]): MossTorch[] =>
  litFlowers(plants).map(({ at, size, depth }) => ({ at: [at[0], at[1] + size * DOME_WASH.flowers.head, at[2]], out: UP, reach: 0, power: DOME_WASH.flowers.power, colour: paintsAt(depth).light, depth, hasHalo: true }));

const medusaLights = (medusas: readonly CaveCreature[]): MossTorch[] =>
  medusas
    .filter((_, index) => index % MEDUSA_TOWER.shines.every === 0)
    .map(({ home, depth }) => ({ at: home, out: DOWN, reach: 0, power: MEDUSA_TOWER.shines.power, colour: paintsAt(depth).light, depth, hasHalo: false }));

export const CAVE_BED: BiomeRules = {
  borders: [],
  elements: {
    cushion: { room: { stem: 0, spread: 1 - PLANTING.cushion.apart, from: 0, to: 1 }, suits: [] },
    'climbing newt': { room: { stem: CLIMBERS.apart / 2, spread: CLIMBERS.apart / 2, from: 0, to: 1 }, suits: [] },
  },
};

export const caveCushionReach = (size: number): number => size * PLANTING.cushion.wide;

const metresApart = apartIn(CAVE_BED);
const CLIMBING_NEWT = { kind: 'climbing newt', size: 1 } as const;
const newtsApart = metresApart(CLIMBING_NEWT, CLIMBING_NEWT);
const cushionOf = (size: number): { readonly kind: string; readonly size: number } => ({ kind: 'cushion', size });

const WIDEST_ROAM = 4.8;

function creaturesIn(plan: CavePlan, shape: CaveShape, floor: CaveFloor, dice: Dice): CaveCreature[] {
  const settled = plan.places.flatMap((place): CaveCreature[] => {
    const look = lookOf(place);
    if (!look) return [];
    const { at, radius, long, depth } = place;
    return CREATURE_KINDS.flatMap((kind) =>
      Array.from({ length: CREATURES[look.climate][kind] }, (_, index): CaveCreature => {
        const roams = kind === 'newt' ? 0.9 + dice() * 1.6 : 1.5 + dice() * Math.min(radius * 0.2, WIDEST_ROAM);
        const [forth, turn] = [(dice() * 2 - 1) * long, dice() * Math.PI * 2];
        const metres = Math.max(0, radius * 0.8 - roams) * Math.sqrt(0.15 + 0.85 * dice());
        const [x, , z] = spotIn(place, forth + Math.sin(turn) * metres, Math.cos(turn) * metres);
        const low = caveFloorAt(floor, x, z) ?? at[1];
        const roof = Math.min(caveRoofAt(floor, x, z) ?? low + 3, low + look.height * 0.8);
        const lift = kind === 'newt' ? 0 : 1.4 + ((index + dice()) / CREATURES[look.climate][kind]) * Math.max(0, roof - low - 3);
        return { kind, home: [x, low + lift, z], out: UP, roams, size: kind === 'jelly' ? between(dice, [0.35, 0.95]) : kind === 'moth' ? between(dice, [0.14, 0.3]) : between(dice, [0.5, 0.9]), pace: 0.6 + dice() * 0.7, phase: dice(), depth };
      }),
    );
  });
  return [...settled, ...climbersIn(plan.places[chamberNamed('mossy')]!, shape, dice)];
}

function climbersIn(place: CavePlace, shape: CaveShape, dice: Dice): CaveCreature[] {
  const climbers: CaveCreature[] = [];
  const { height } = lookOf(place)!;
  for (let attempt = 0; attempt < CLIMBERS.count * 20 && climbers.length < CLIMBERS.count; attempt++) {
    const rise = CLIMBERS.rises[0] + (CLIMBERS.rises[1] - CLIMBERS.rises[0]) * ((climbers.length + dice()) / CLIMBERS.count);
    const wall = wallOf(shape, place, height, [rise, rise], dice);
    if (!wall || metresToAxis(place, wall.at[0], wall.at[2]) > place.radius * 1.05 || climbers.some(({ home }) => Math.hypot(home[0] - wall.at[0], home[1] - wall.at[1], home[2] - wall.at[2]) < newtsApart)) continue;
    const size = between(dice, CLIMBERS.size);
    climbers.push({ kind: 'newt', home: wall.at, out: wall.out, roams: between(dice, CLIMBERS.roams), size, pace: size * between(dice, CLIMBERS.pacePerSize), phase: dice(), depth: place.depth });
  }
  return climbers;
}

export function growCaveLife(shape: CaveShape, floor: CaveFloor): CaveLife {
  const { plan } = shape;
  const mossDice = diceOf(CAVE_MOSS.seed, 1);
  const plantDice = diceOf(PLANTING.seed, 1);
  const rest = restIn(plan, floor, plantDice);
  const sown = plantsIn(plan, shape, floor, plantDice);
  const medusas = medusasOf(shape);
  return {
    moss: [...mossOn(plan, shape, mossDice), ...rest.moss, ...hangingLights(sown), ...medusaLights(medusas), ...wallWash(shape), ...flowerLights(sown)],
    plants: [...rest.plants, ...rootedApart(sown, new Set([...litLianas(sown), ...litFlowers(sown)]))],
    creatures: [...creaturesIn(plan, shape, floor, plantDice), ...medusas],
  };
}

const STOOL = takesSitter({ front: PLANTING.seatSoft, back: -PLANTING.seatSoft, tall: PLANTING.seatHeight, half: PLANTING.seatSoft / 2, on: 'soft' });

export const stoolsAmong = (plants: readonly CavePlant[]): readonly Accepting[] => plants.filter(({ kind }) => kind === 'seat').map(({ at, yaw }) => movedAccepting(STOOL, at, yaw + Math.PI));

const FIRM = ['spire', 'bracket', 'lantern'] as const satisfies readonly PlantKind[];
export type FirmKind = (typeof FIRM)[number];
export type FirmPlant = CavePlant & { readonly kind: FirmKind };

export const isFirm = (plant: CavePlant): plant is FirmPlant => (FIRM as readonly PlantKind[]).includes(plant.kind);

interface Raised {
  readonly radius: number;
  readonly to: number;
}

type Raising = (plant: CavePlant, floor: CaveFloor) => Raised | undefined;

const lowSpire: Raising = ({ kind, at, size, on }, floor) => {
  if (kind !== 'spire' || on !== 'roof') return undefined;
  const { blockedRadius, blockHeight, lowSpire: headroom } = PLANTING;
  const low = caveFloorAt(floor, at[0], at[2]);
  const tip = at[1] - size;
  return low !== undefined && tip < low + headroom ? { radius: Math.max(0.35, blockedRadius * (low + headroom - tip)), to: low + blockHeight } : undefined;
};

const softPlant: Raising = (plant, floor) => {
  const { kind, at, size, on } = plant;
  const { seatRadius, seatHeight, cushion } = PLANTING;
  if (on !== 'floor') return lowSpire(plant, floor);
  if (kind === 'seat') return { radius: seatRadius, to: at[1] + seatHeight };
  return kind === 'cushion' ? { radius: cushion.wide * size * 0.8, to: at[1] + cushion.soft * size } : undefined;
};

const firmPlant: Raising = (plant) => {
  const { at, size, on } = plant;
  const { blockedRadius, blockHeight, tallBlocks } = PLANTING;
  return on === 'floor' && isFirm(plant) && size >= tallBlocks ? { radius: blockedRadius * size, to: at[1] + blockHeight } : undefined;
};

const raiseWith = (raising: Raising) => (floor: CaveFloor, plants: readonly CavePlant[], cell: number): ReadonlyMap<number, number> => {
  const tops = new Map<number, number>();
  for (const { plant, raised } of plants.map((plant) => ({ plant, raised: raising(plant, floor) }))) {
    if (!raised) continue;
    const { radius, to } = raised;
    const [column, row] = [(plant.at[0] - floor.left) / cell, (plant.at[2] - floor.near) / cell];
    const reach = Math.ceil(radius / cell);
    for (let down = Math.floor(row) - reach; down <= Math.ceil(row) + reach; down++) {
      for (let across = Math.floor(column) - reach; across <= Math.ceil(column) + reach; across++) {
        const slot = down * floor.across + across;
        if (Math.hypot(across - column, down - row) * cell > Math.max(radius, cell * 0.71) || floor.floors[slot] === undefined) continue;
        tops.set(slot, Math.max(floor.floors[slot], tops.get(slot) ?? -Infinity, to));
      }
    }
  }
  return tops;
};

export const softTops = raiseWith(softPlant);
export const firmTops = raiseWith(firmPlant);
