/** @central Everything that lives in the caves. Moss is sparse: a patch glows on the wall every few strides of the way down, now on one side and now on the other, like torches, and side ways get fewer and dimmer ones. Each climate grows its own plants, listed in GROWTH, and keeps its own creatures, listed in CREATURES. Walls carry more of it than the floor, so the light and the shapes close in from every side. CAVE_WILD is the knob for how far each one strays from its kind: lean, twist, uneven growth and a slow warp, over a few different bodies. Every nook to rest in has a warm lantern plant, stone seats and a soft ring of moss. */
import { diceOf } from '../sanctuary-plan.ts';
import { linearOf, type Colour } from '../colour.ts';
import { caveFloorAt, caveRoofAt, type CaveFloor } from './cave-floor.ts';
import { CHAMBERS, paintsAt, REST_NEON, type ClimateName } from './cave-look.ts';
import type { CavePlan, CaveTunnel, Spot } from './cave-plan.ts';
import { CAVE_ROCK, type CaveShape } from './cave-shape.ts';

type Dice = () => number;

export const CAVE_MOSS = {
  seed: 41,
  everyMetres: 9,
  asideEveryMetres: 17,
  firstAt: 4,
  low: 0.9,
  high: 2.3,
  patch: [0.75, 1.25],
  power: 2.6,
  asidePower: 0.9,
  restPower: 4.2,
  chamberTorches: 5,
  chamberPower: 5.5,
  keepsFromGallery: 8,
} as const;

export interface MossTorch {
  readonly at: Spot;
  readonly out: Spot;
  readonly reach: number;
  readonly power: number;
  readonly colour: Colour;
  readonly depth: number;
  readonly onWay: boolean;
}

export const PLANT_KINDS = ['fern', 'reed', 'tendril', 'mushroom', 'crystal', 'frostflower', 'spire', 'bracket', 'lantern', 'seat'] as const;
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
  readonly roams: number;
  readonly size: number;
  readonly pace: number;
  readonly phase: number;
  readonly depth: number;
}

interface Growth {
  readonly kind: PlantKind;
  readonly perChamber: number;
  readonly perTunnel: number;
  readonly size: readonly [number, number];
  readonly on: Perch;
}

export const GROWTH: Readonly<Record<ClimateName, readonly Growth[]>> = {
  rain: [
    { kind: 'fern', perChamber: 30, perTunnel: 3, size: [0.5, 1.5], on: 'floor' },
    { kind: 'fern', perChamber: 46, perTunnel: 5, size: [0.35, 1.1], on: 'wall' },
    { kind: 'bracket', perChamber: 34, perTunnel: 4, size: [0.35, 1], on: 'wall' },
    { kind: 'tendril', perChamber: 30, perTunnel: 2, size: [1, 3], on: 'roof' },
    { kind: 'tendril', perChamber: 30, perTunnel: 2, size: [0.7, 2], on: 'wall' },
    { kind: 'spire', perChamber: 14, perTunnel: 1, size: [0.8, 2.2], on: 'roof' },
  ],
  lagoon: [
    { kind: 'reed', perChamber: 35, perTunnel: 3, size: [0.7, 1.9], on: 'floor' },
    { kind: 'fern', perChamber: 18, perTunnel: 2, size: [0.35, 1], on: 'wall' },
    { kind: 'bracket', perChamber: 48, perTunnel: 5, size: [0.35, 1.2], on: 'wall' },
    { kind: 'tendril', perChamber: 26, perTunnel: 3, size: [1.4, 4.2], on: 'roof' },
    { kind: 'tendril', perChamber: 31, perTunnel: 3, size: [0.9, 2.8], on: 'wall' },
    { kind: 'spire', perChamber: 18, perTunnel: 1, size: [1, 3], on: 'roof' },
  ],
  spores: [
    { kind: 'mushroom', perChamber: 40, perTunnel: 4, size: [0.35, 3.4], on: 'floor' },
    { kind: 'mushroom', perChamber: 50, perTunnel: 5, size: [0.25, 1.2], on: 'wall' },
    { kind: 'bracket', perChamber: 72, perTunnel: 7, size: [0.4, 1.7], on: 'wall' },
    { kind: 'fern', perChamber: 10, perTunnel: 1, size: [0.4, 0.9], on: 'floor' },
    { kind: 'tendril', perChamber: 18, perTunnel: 1, size: [1, 2.4], on: 'roof' },
  ],
  ember: [
    { kind: 'crystal', perChamber: 32, perTunnel: 3, size: [0.4, 2.3], on: 'floor' },
    { kind: 'crystal', perChamber: 86, perTunnel: 8, size: [0.3, 1.6], on: 'wall' },
    { kind: 'bracket', perChamber: 22, perTunnel: 2, size: [0.3, 0.8], on: 'wall' },
    { kind: 'crystal', perChamber: 22, perTunnel: 1, size: [0.5, 1.8], on: 'roof' },
    { kind: 'spire', perChamber: 14, perTunnel: 1, size: [0.7, 1.9], on: 'floor' },
  ],
  frost: [
    { kind: 'frostflower', perChamber: 36, perTunnel: 3, size: [0.35, 1.2], on: 'floor' },
    { kind: 'frostflower', perChamber: 76, perTunnel: 7, size: [0.3, 1.05], on: 'wall' },
    { kind: 'crystal', perChamber: 44, perTunnel: 4, size: [0.3, 1.3], on: 'wall' },
    { kind: 'spire', perChamber: 34, perTunnel: 3, size: [0.6, 3], on: 'roof' },
    { kind: 'crystal', perChamber: 10, perTunnel: 0, size: [0.4, 1.4], on: 'floor' },
  ],
};

export const CREATURES: Readonly<Record<ClimateName, Readonly<Record<CreatureKind, number>>>> = {
  rain: { newt: 3, jelly: 0, moth: 9 },
  lagoon: { newt: 5, jelly: 12, moth: 2 },
  spores: { newt: 2, jelly: 5, moth: 12 },
  ember: { newt: 6, jelly: 0, moth: 8 },
  frost: { newt: 2, jelly: 7, moth: 7 },
};

export const PLANTING = { seed: 97, wallFrom: 0.35, wallTo: 5.5, wallShare: 0.72, keepsFromGallery: 5, reachesUp: { fern: 0.55, mushroom: 1.1, frostflower: 0.3, crystal: 0.15, tendril: -3 }, roomInTheMiddle: 1.15, wallGap: 0.3, tallBlocks: 1.4, blockedRadius: 0.2, blockHeight: 3, seatRadius: 0.62, seatHeight: 0.44, waterGap: 0.4 } as const;

export interface CaveLife {
  readonly moss: readonly MossTorch[];
  readonly plants: readonly CavePlant[];
  readonly creatures: readonly CaveCreature[];
}

const between = (dice: Dice, [low, high]: readonly [number, number]): number => low + (high - low) * dice();
const UP: Spot = [0, 1, 0];
const DOWN: Spot = [0, -1, 0];
const climateOf = (depth: number): ClimateName => CHAMBERS[Math.max(0, Math.min(CHAMBERS.length - 1, Math.round(depth)))]!.climate;

interface Stretch {
  readonly at: Spot;
  readonly aside: readonly [number, number];
}

function pointAlong(tunnel: CaveTunnel, metres: number): Stretch | undefined {
  let left = metres;
  for (let index = 1; index < tunnel.points.length; index++) {
    const [a, b] = [tunnel.points[index - 1]!, tunnel.points[index]!];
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

const lengthOf = (tunnel: CaveTunnel): number => tunnel.points.slice(1).reduce((sum, b, index) => sum + Math.hypot(b[0] - tunnel.points[index]![0], b[2] - tunnel.points[index]![2]), 0);

function wallBeside(shape: CaveShape, from: Spot, way: readonly [number, number], farthest: number): { readonly at: Spot; readonly out: Spot } | undefined {
  const rockAt = (x: number, y: number, z: number): number => {
    const column = shape.column(x, z);
    return column ? shape.rock(column, y) : 1;
  };
  const step = 0.24;
  if (rockAt(...from) > 0) return undefined;
  for (let metres = step; metres < farthest; metres += step) {
    if (rockAt(from[0] + way[0] * metres, from[1], from[2] + way[1] * metres) <= 0) continue;
    let [open, shut] = [metres - step, metres];
    for (let halving = 0; halving < 3; halving++) {
      const middle = (open + shut) / 2;
      if (rockAt(from[0] + way[0] * middle, from[1], from[2] + way[1] * middle) > 0) shut = middle;
      else open = middle;
    }
    const at: Spot = [from[0] + way[0] * shut, from[1], from[2] + way[1] * shut];
    const e = 0.35;
    const slope: Spot = [rockAt(at[0] - e, at[1], at[2]) - rockAt(at[0] + e, at[1], at[2]), rockAt(at[0], at[1] - e, at[2]) - rockAt(at[0], at[1] + e, at[2]), rockAt(at[0], at[1], at[2] - e) - rockAt(at[0], at[1], at[2] + e)];
    const size = Math.hypot(...slope) || 1;
    return { at, out: [slope[0] / size, slope[1] / size, slope[2] / size] };
  }
  return undefined;
}

function mossAlong(plan: CavePlan, shape: CaveShape, dice: Dice): MossTorch[] {
  const moss: MossTorch[] = [];
  let side = 1;
  const hang = (spot: Stretch, isWay: boolean, farthest: number, power: number): void => {
    const depth = shape.column(spot.at[0], spot.at[2])?.depth;
    if (depth === undefined || spot.at[2] > plan.gallery[2] - CAVE_MOSS.keepsFromGallery) return;
    for (const turn of [side, -side]) {
      const from: Spot = [spot.at[0], spot.at[1] + between(dice, [CAVE_MOSS.low, CAVE_MOSS.high]), spot.at[2]];
      const wall = wallBeside(shape, from, [spot.aside[0] * turn, spot.aside[1] * turn], farthest);
      if (!wall) continue;
      side = -turn;
      moss.push({ ...wall, reach: between(dice, CAVE_MOSS.patch), power: power * (0.8 + 0.4 * dice()), colour: paintsAt(depth).neon, depth, onWay: isWay });
      return;
    }
  };
  const along = (tunnel: CaveTunnel, every: number, power: number): void => {
    const metres = lengthOf(tunnel);
    const count = Math.max(1, Math.round(metres / every));
    for (let index = 0; index < count; index++) {
      const spot = pointAlong(tunnel, ((index + 0.5) / count) * metres);
      const inChamber = spot && plan.places.some(({ at, chamber, radius }) => chamber !== undefined && Math.hypot(at[0] - spot.at[0], at[2] - spot.at[2]) < radius - 1);
      if (spot && !inChamber) hang(spot, tunnel.onWay, tunnel.width + 3, power);
    }
  };
  const ways = [plan.throat, ...plan.way.slice(1).map((cell, index) => plan.tunnels.find(({ from, to }) => from === plan.way[index] && to === cell)!), plan.hall];
  for (const tunnel of ways) along(tunnel, CAVE_MOSS.everyMetres, CAVE_MOSS.power);
  for (const tunnel of plan.tunnels) if (!tunnel.onWay) along(tunnel, CAVE_MOSS.asideEveryMetres, CAVE_MOSS.asidePower);
  for (const { at, chamber, radius } of plan.places) {
    if (chamber === undefined) continue;
    const turned = dice() * Math.PI * 2;
    for (let index = 0; index < CAVE_MOSS.chamberTorches; index++) {
      const angle = turned + (index / CAVE_MOSS.chamberTorches) * Math.PI * 2;
      hang({ at, aside: [Math.cos(angle), Math.sin(angle)] }, true, radius * 1.3, CAVE_MOSS.chamberPower);
    }
  }
  return moss;
}

function restIn(plan: CavePlan, floor: CaveFloor, dice: Dice): Pick<CaveLife, 'moss' | 'plants'> {
  const moss: MossTorch[] = [];
  const plants: CavePlant[] = [];
  const warm = linearOf(REST_NEON);
  for (const { at, nook, radius, depth } of plan.places) {
    if (nook === undefined) continue;
    const turned = dice() * Math.PI * 2;
    const spotAt = (angle: number, metres: number): Spot => {
      const [x, z] = [at[0] + Math.cos(angle) * metres, at[2] + Math.sin(angle) * metres];
      return [x, caveFloorAt(floor, x, z) ?? at[1], z];
    };
    const lamp = spotAt(turned, 0.9);
    moss.push({ at: [lamp[0], lamp[1] + 1.35, lamp[2]], out: [0, 1, 0], reach: 0, power: CAVE_MOSS.restPower, colour: warm, depth, onWay: false });
    moss.push({ at: lamp, out: [0, 1, 0], reach: 2.1, power: 0.4, colour: warm, depth, onWay: false });
    plants.push({ kind: 'lantern', at: lamp, size: 1.35, yaw: turned, on: 'floor', along: UP, depth, phase: dice() });
    for (const share of [0.8, 1.5, 2.3]) {
      const angle = turned + share * 2;
      plants.push({ kind: 'seat', at: spotAt(angle, radius * 0.56), size: 1, yaw: angle, on: 'floor', along: UP, depth, phase: dice() });
    }
  }
  return { moss, plants };
}

function plantsIn(plan: CavePlan, shape: CaveShape, floor: CaveFloor, dice: Dice): CavePlant[] {
  const plants: CavePlant[] = [];
  const put = (growth: Growth, x: number, z: number, depth: number, water: number): void => {
    const [low, high] = [caveFloorAt(floor, x, z), caveRoofAt(floor, x, z)];
    if (low === undefined || high === undefined || high - low < 2) return;
    if (growth.kind !== 'reed' && growth.on === 'floor' && low < water - PLANTING.waterGap) return;
    const share = dice() ** 2.2;
    const size = Math.min((high - low) * (growth.on === 'roof' ? 0.42 : 0.5), growth.size[0] + (growth.size[1] - growth.size[0]) * share);
    const at: Spot = [x, growth.on === 'roof' ? high + 0.05 : low - 0.04, z];
    plants.push({ kind: growth.kind, at, size, yaw: dice() * Math.PI * 2, on: growth.on, along: growth.on === 'roof' ? DOWN : UP, depth, phase: dice() });
  };
  const cling = (growth: Growth, from: Spot, way: readonly [number, number], farthest: number, depth: number): void => {
    const [low, high] = [caveFloorAt(floor, from[0], from[2]), caveRoofAt(floor, from[0], from[2])];
    if (low === undefined || high === undefined || high - low < 2 || from[2] > plan.gallery[2] - PLANTING.keepsFromGallery) return;
    const up = PLANTING.wallFrom + (Math.min(PLANTING.wallTo, (high - low) * PLANTING.wallShare) - PLANTING.wallFrom) * dice() ** 1.2;
    const wall = wallBeside(shape, [from[0], low + up, from[2]], way, farthest);
    if (!wall) return;
    const rises = PLANTING.reachesUp[growth.kind as keyof typeof PLANTING.reachesUp] ?? 0;
    const lean: Spot = [wall.out[0], wall.out[1] + rises, wall.out[2]];
    const long = Math.hypot(...lean) || 1;
    const size = Math.min((high - low) * 0.4, growth.size[0] + (growth.size[1] - growth.size[0]) * dice() ** 1.8);
    const { at, out } = wall;
    const sunk = 0.04 + 0.03 * size;
    const isShelf = growth.kind === 'bracket';
    plants.push({ kind: growth.kind, at: [at[0] - out[0] * sunk, at[1] - out[1] * sunk, at[2] - out[2] * sunk], size, yaw: isShelf ? (dice() - 0.5) * 0.7 : dice() * Math.PI * 2, on: 'wall', along: [lean[0] / long, lean[1] / long, lean[2] / long], depth, phase: dice() });
  };
  for (const { at, chamber, radius, depth } of plan.places) {
    if (chamber === undefined) continue;
    const water = CHAMBERS[chamber]!.pool > 0 ? at[1] - CAVE_ROCK.waterBelowFloor : -Infinity;
    for (const growth of GROWTH[CHAMBERS[chamber]!.climate]) {
      for (let index = 0; index < growth.perChamber; index++) {
        const angle = dice() * Math.PI * 2;
        if (growth.on === 'wall') {
          const inward = radius * 0.45 * dice();
          const beside = dice() * Math.PI * 2;
          cling(growth, [at[0] + Math.cos(beside) * inward, at[1], at[2] + Math.sin(beside) * inward], [Math.cos(angle), Math.sin(angle)], radius * 2, depth);
          continue;
        }
        const metres = radius * (growth.on === 'roof' ? Math.sqrt(dice()) * 0.85 : 0.42 + 0.62 * Math.sqrt(dice()));
        put(growth, at[0] + Math.cos(angle) * metres, at[2] + Math.sin(angle) * metres, depth, water);
      }
    }
  }
  for (const tunnel of [plan.throat, ...plan.tunnels]) {
    const metres = lengthOf(tunnel);
    const from = plan.places[tunnel.from]?.depth ?? 0;
    const depth = (from + plan.places[tunnel.to]!.depth) / 2;
    for (const growth of GROWTH[climateOf(depth)]) {
      for (let index = 0; index < growth.perTunnel; index++) {
        const spot = pointAlong(tunnel, metres * (tunnel === plan.throat ? 0.6 + 0.4 * dice() : dice()));
        if (!spot) continue;
        if (growth.on === 'wall') {
          const hand = dice() < 0.5 ? -1 : 1;
          cling(growth, spot.at, [spot.aside[0] * hand, spot.aside[1] * hand], tunnel.width + 3, depth);
          continue;
        }
        const aside = growth.on === 'roof' ? (dice() * 2 - 1) * tunnel.width * 0.6 : (dice() < 0.5 ? -1 : 1) * (PLANTING.roomInTheMiddle + dice() * (tunnel.width - PLANTING.roomInTheMiddle));
        put(growth, spot.at[0] + spot.aside[0] * aside, spot.at[2] + spot.aside[1] * aside, depth, -Infinity);
      }
    }
  }
  return plants;
}

function creaturesIn(plan: CavePlan, floor: CaveFloor, dice: Dice): CaveCreature[] {
  return plan.places.flatMap(({ at, chamber, radius, depth }): CaveCreature[] => {
    if (chamber === undefined) return [];
    const look = CHAMBERS[chamber]!;
    return CREATURE_KINDS.flatMap((kind) =>
      Array.from({ length: CREATURES[look.climate][kind] }, (): CaveCreature => {
        const [angle, roams] = [dice() * Math.PI * 2, kind === 'newt' ? 0.9 + dice() * 1.6 : 1.5 + dice() * radius * 0.28];
        const metres = Math.max(0, radius * 0.8 - roams) * Math.sqrt(0.15 + 0.85 * dice());
        const [x, z] = [at[0] + Math.cos(angle) * metres, at[2] + Math.sin(angle) * metres];
        const low = caveFloorAt(floor, x, z) ?? at[1];
        const roof = Math.min(caveRoofAt(floor, x, z) ?? low + 3, low + look.height * 0.8);
        const lift = kind === 'newt' ? 0 : 1.4 + dice() * Math.max(0, roof - low - 3);
        return { kind, home: [x, low + lift, z], roams, size: kind === 'jelly' ? between(dice, [0.35, 0.95]) : kind === 'moth' ? between(dice, [0.14, 0.3]) : between(dice, [0.5, 0.9]), pace: 0.6 + dice() * 0.7, phase: dice(), depth };
      }),
    );
  });
}

export function growCaveLife(shape: CaveShape, floor: CaveFloor): CaveLife {
  const { plan } = shape;
  const mossDice = diceOf(CAVE_MOSS.seed, 1);
  const plantDice = diceOf(PLANTING.seed, 1);
  const rest = restIn(plan, floor, plantDice);
  return {
    moss: [...mossAlong(plan, shape, mossDice), ...rest.moss],
    plants: [...rest.plants, ...plantsIn(plan, shape, floor, plantDice)],
    creatures: creaturesIn(plan, floor, plantDice),
  };
}

const BLOCKERS: readonly PlantKind[] = ['mushroom', 'crystal', 'spire', 'lantern'];

export function blockWithPlants(floor: CaveFloor, plants: readonly CavePlant[], cell: number): void {
  for (const { kind, at, size, on } of plants) {
    const isSeat = kind === 'seat';
    if (on !== 'floor' || (!isSeat && (!BLOCKERS.includes(kind) || size < PLANTING.tallBlocks))) continue;
    const radius = isSeat ? PLANTING.seatRadius : PLANTING.blockedRadius * size;
    const [column, row] = [(at[0] - floor.left) / cell, (at[2] - floor.near) / cell];
    const reach = Math.ceil(radius / cell);
    for (let down = Math.floor(row) - reach; down <= Math.ceil(row) + reach; down++) {
      for (let across = Math.floor(column) - reach; across <= Math.ceil(column) + reach; across++) {
        const slot = down * floor.across + across;
        if (Math.hypot(across - column, down - row) * cell > Math.max(radius, cell * 0.71) || floor.floors[slot] === undefined) continue;
        floor.floors[slot] = Math.max(floor.floors[slot], at[1] + (isSeat ? PLANTING.seatHeight : PLANTING.blockHeight));
      }
    }
  }
}

