/** @central Everything that lives in the caves. Moss is sparse: a patch glows on the wall every few strides of the way down, now on one side and now on the other, like torches, and side ways get fewer and dimmer ones. Each climate grows its own plants, listed in GROWTH, and keeps its own creatures, listed in CREATURES. Every nook to rest in has a warm lantern plant, stone seats and a soft ring of moss. */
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

export const PLANT_KINDS = ['fern', 'reed', 'tendril', 'mushroom', 'crystal', 'frostflower', 'spire', 'lantern', 'seat'] as const;
export type PlantKind = (typeof PLANT_KINDS)[number];

export interface CavePlant {
  readonly kind: PlantKind;
  readonly at: Spot;
  readonly size: number;
  readonly yaw: number;
  readonly hangs: boolean;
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
  readonly hangs: boolean;
}

export const GROWTH: Readonly<Record<ClimateName, readonly Growth[]>> = {
  rain: [
    { kind: 'fern', perChamber: 54, perTunnel: 5, size: [0.5, 1.5], hangs: false },
    { kind: 'tendril', perChamber: 30, perTunnel: 2, size: [1, 3], hangs: true },
    { kind: 'spire', perChamber: 14, perTunnel: 1, size: [0.8, 2.2], hangs: true },
  ],
  lagoon: [
    { kind: 'reed', perChamber: 70, perTunnel: 4, size: [0.7, 1.9], hangs: false },
    { kind: 'tendril', perChamber: 44, perTunnel: 3, size: [1.4, 4.2], hangs: true },
    { kind: 'spire', perChamber: 18, perTunnel: 1, size: [1, 3], hangs: true },
  ],
  spores: [
    { kind: 'mushroom', perChamber: 60, perTunnel: 6, size: [0.35, 3.4], hangs: false },
    { kind: 'fern', perChamber: 16, perTunnel: 1, size: [0.4, 0.9], hangs: false },
    { kind: 'tendril', perChamber: 18, perTunnel: 1, size: [1, 2.4], hangs: true },
  ],
  ember: [
    { kind: 'crystal', perChamber: 46, perTunnel: 4, size: [0.4, 2.3], hangs: false },
    { kind: 'crystal', perChamber: 22, perTunnel: 1, size: [0.5, 1.8], hangs: true },
    { kind: 'spire', perChamber: 14, perTunnel: 1, size: [0.7, 1.9], hangs: false },
  ],
  frost: [
    { kind: 'frostflower', perChamber: 58, perTunnel: 5, size: [0.35, 1.2], hangs: false },
    { kind: 'spire', perChamber: 34, perTunnel: 3, size: [0.6, 3], hangs: true },
    { kind: 'crystal', perChamber: 10, perTunnel: 0, size: [0.4, 1.4], hangs: false },
  ],
};

export const CREATURES: Readonly<Record<ClimateName, Readonly<Record<CreatureKind, number>>>> = {
  rain: { newt: 3, jelly: 0, moth: 9 },
  lagoon: { newt: 5, jelly: 12, moth: 2 },
  spores: { newt: 2, jelly: 5, moth: 12 },
  ember: { newt: 6, jelly: 0, moth: 8 },
  frost: { newt: 2, jelly: 7, moth: 7 },
};

export const PLANTING = { seed: 97, roomInTheMiddle: 1.15, wallGap: 0.3, tallBlocks: 1.4, blockedRadius: 0.2, blockHeight: 3, seatRadius: 0.62, seatHeight: 0.44, waterGap: 0.4 } as const;

export interface CaveLife {
  readonly moss: readonly MossTorch[];
  readonly plants: readonly CavePlant[];
  readonly creatures: readonly CaveCreature[];
}

const between = (dice: Dice, [low, high]: readonly [number, number]): number => low + (high - low) * dice();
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
  const step = 0.12;
  if (rockAt(...from) > 0) return undefined;
  for (let metres = step; metres < farthest; metres += step) {
    const at: Spot = [from[0] + way[0] * metres, from[1], from[2] + way[1] * metres];
    if (rockAt(...at) <= 0) continue;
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
    plants.push({ kind: 'lantern', at: lamp, size: 1.35, yaw: turned, hangs: false, depth, phase: dice() });
    for (const share of [0.8, 1.5, 2.3]) {
      const angle = turned + share * 2;
      plants.push({ kind: 'seat', at: spotAt(angle, radius * 0.56), size: 1, yaw: angle, hangs: false, depth, phase: dice() });
    }
  }
  return { moss, plants };
}

function plantsIn(plan: CavePlan, floor: CaveFloor, dice: Dice): CavePlant[] {
  const plants: CavePlant[] = [];
  const put = (growth: Growth, x: number, z: number, depth: number, water: number): void => {
    const [low, high] = [caveFloorAt(floor, x, z), caveRoofAt(floor, x, z)];
    if (low === undefined || high === undefined || high - low < 2) return;
    if (growth.kind !== 'reed' && !growth.hangs && low < water - PLANTING.waterGap) return;
    const share = dice() ** 2.2;
    const size = Math.min((high - low) * (growth.hangs ? 0.42 : 0.5), growth.size[0] + (growth.size[1] - growth.size[0]) * share);
    const at: Spot = [x, growth.hangs ? high + 0.05 : low - 0.04, z];
    plants.push({ kind: growth.kind, at, size, yaw: dice() * Math.PI * 2, hangs: growth.hangs, depth, phase: dice() });
  };
  for (const { at, chamber, radius, depth } of plan.places) {
    if (chamber === undefined) continue;
    const water = CHAMBERS[chamber]!.pool > 0 ? at[1] - CAVE_ROCK.waterBelowFloor : -Infinity;
    for (const growth of GROWTH[CHAMBERS[chamber]!.climate]) {
      for (let index = 0; index < growth.perChamber; index++) {
        const angle = dice() * Math.PI * 2;
        const metres = radius * (growth.hangs ? Math.sqrt(dice()) * 0.85 : 0.42 + 0.62 * Math.sqrt(dice()));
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
        const aside = growth.hangs ? (dice() * 2 - 1) * tunnel.width * 0.6 : (dice() < 0.5 ? -1 : 1) * (PLANTING.roomInTheMiddle + dice() * (tunnel.width - PLANTING.roomInTheMiddle));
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
    plants: [...rest.plants, ...plantsIn(plan, floor, plantDice)],
    creatures: creaturesIn(plan, floor, plantDice),
  };
}

const BLOCKERS: readonly PlantKind[] = ['mushroom', 'crystal', 'spire', 'lantern'];

export function blockWithPlants(floor: CaveFloor, plants: readonly CavePlant[], cell: number): void {
  for (const { kind, at, size, hangs } of plants) {
    const isSeat = kind === 'seat';
    if (hangs || (!isSeat && (!BLOCKERS.includes(kind) || size < PLANTING.tallBlocks))) continue;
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

