/** @central Where every rock of the world stands. Four tiers of cells cover the planet: giants, the pillars of the meadow, large rocks and small ones, each rock wholly inside its own cell, so that one look at one cell per tier tells what stands at a point. A rock is only planted where its whole foot is clear of gardens, sanctuaries, water, pillars, cacti and whatever else the caller keeps free, and where no larger rock already stands. ROCK_TIERS holds how many and how large, ROCK_LAND where they gather. */
import { hurried, type Patient } from '../math/patience.ts';
import { add, anyPerpendicular, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { type Cell, type CellGrid, createCellGrid } from './cell-grid.ts';
import { faceSpotOf, type FaceSpot } from './cube-sphere.ts';
import { type Clearance, groveAt } from './forest.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';
import { ringAround } from './places.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { NO_ROCK, ROCK_KINDS, ROCK_NAMES, ROCK_VARIANTS, type RockKind, type RockModel, rockModels, rockTopAt } from './rock-shapes.ts';
import { inPillarField } from './sand-landmarks.ts';
import { isCactusLand, isCanyon } from './sand-land.ts';
import { shrineTopAt } from './shrine.ts';
import { CARVED_STAIR, stairMiddle, treadAt } from './stair-rock.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';
import { FULL_TURN } from './turns.ts';

export const ROCK_LAND = {
  strewnMetres: 64,
  strewnFrom: -0.05,
  strewnFull: 0.4,
  mountainMetres: 130,
  mountainAbove: -0.08,
  purest: 0.65,
  greenAtRim: 0.4,
  sharedBearings: 6,
  seat: { bearings: 24, from: 3, rims: [0.7, 0.85, 1] },
  aboveSea: 1.3,
  pillarMargin: 0.03,
  solidFrom: 0.4,
  gladeMetres: 16,
  besideMetres: 0.8,
  canyonStrews: 0.2,
  narrowestCell: 0.72,
  shrinks: 0.9,
} as const;

export const ROCK_VIEW = { towers: 9, crowdMetres: 85, crowd: 4, pillars: 6, backMetres: { canyon: [26], mountain: [38, 31, 24] }, openMetres: 4, thinWood: 0.35, beforeStair: [30, 26, 21, 15], wayStep: 3, stairBuried: 3 } as const;

type Land = 'canyon' | 'sand' | 'meadow';
type Weights = Partial<Readonly<Record<RockKind, number>>>;

export interface RockTier {
  readonly side: number;
  readonly smallest: number;
  readonly largest: number;
  readonly rarity: number;
  readonly steepest: number;
  readonly margin: number;
  readonly attempts: number;
  readonly bearings: number;
  readonly share: Readonly<Record<Land, number>>;
  readonly kinds: Readonly<Record<Land, Weights>>;
}

const KEEPS_SIZE: ReadonlySet<RockKind> = new Set(['temple']);

const STONES: Readonly<Record<Land, Weights>> = { canyon: { meteor: 1 }, sand: { meteor: 1 }, meadow: { boulder: 1 } };

export const ROCK_TIERS = {
  giant: { side: 14, smallest: 0.55, largest: 1.12, rarity: 1, steepest: 14, margin: 3, attempts: 8, bearings: 10, share: { canyon: 0.94, sand: 0.12, meadow: 0.75 }, kinds: { canyon: { mesa: 5, butte: 3, spire: 2 }, sand: { butte: 1, spire: 2 }, meadow: { temple: 1 } } },
  pillar: { side: 42, smallest: 0.42, largest: 1.16, rarity: 1.1, steepest: 9, margin: 0.7, attempts: 9, bearings: 8, share: { canyon: 0, sand: 0, meadow: 0.92 }, kinds: { canyon: {}, sand: {}, meadow: { pillar: 3, bluff: 1.3 } } },
  large: { side: 48, smallest: 0.9, largest: 4.6, rarity: 2.6, steepest: 1.6, margin: 1.2, attempts: 2, bearings: 6, share: { canyon: 0.4, sand: 0.5, meadow: 0.34 }, kinds: STONES },
  small: { side: 150, smallest: 0.12, largest: 1, rarity: 2.4, steepest: 0.8, margin: 0.5, attempts: 1, bearings: 0, share: { canyon: 0.3, sand: 0.4, meadow: 0.26 }, kinds: STONES },
} as const satisfies Readonly<Record<string, RockTier>>;

const HIGHEST = PLANET.radius + PLANET.terrainCeiling + 40;

type TierName = keyof typeof ROCK_TIERS;
const TIER_NAMES = Object.keys(ROCK_TIERS) as readonly TierName[];

export interface Rock {
  readonly kind: RockKind;
  readonly model: number;
  readonly foot: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
  readonly size: number;
  readonly reach: number;
  readonly top: number;
  readonly own: number;
}

export interface Rocks {
  readonly all: readonly Rock[];
  readonly models: readonly RockModel[];
  readonly topAt: (direction: Vec3, spot?: FaceSpot) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly near: Clearance;
  readonly crowdsTrees: Clearance;
  readonly clearOf: (direction: Vec3, metres?: number) => Vec3;
  readonly viewOf: (scenery: Scenery, from: Vec3) => { readonly at: Vec3; readonly toward: Vec3 } | undefined;
}

export type Scenery = 'canyon' | 'mountain' | 'temple';

const SALT = { strewn: 230, mountain: 231, traits: 232, kind: 233, turn: 234, place: 235 } as const;
const unitOf = (hash: number): number => (hash >>> 8) / 0x1000000;
const metresBetween = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;

function noiseOver(up: Vec3, metres: number, salt: number): number {
  const across = PLANET.radius / metres;
  return gradientNoise3(up[0] * across, up[1] * across, up[2] * across, salt);
}

const AT_THE_SHORE = PLANET.radius + TERRAIN.seaLevel + ROCK_LAND.aboveSea;

function landAt(up: Vec3, seed: number, radius: number = AT_THE_SHORE): Land | undefined {
  const { sand, meadow } = biomeAt(scale(up, radius), up, seed);
  if (sand > ROCK_LAND.purest) return isCanyon(up, seed) ? 'canyon' : 'sand';
  return meadow > ROCK_LAND.purest ? 'meadow' : undefined;
}

const strewnAt = (up: Vec3, seed: number, more: number): number => smoothstep(ROCK_LAND.strewnFrom, ROCK_LAND.strewnFull, noiseOver(up, ROCK_LAND.strewnMetres, seed + SALT.strewn) + more);

function shareAt(tier: TierName, land: Land, up: Vec3, seed: number): number {
  const share = ROCK_TIERS[tier].share[land];
  if (tier === 'giant' || tier === 'pillar') return land !== 'meadow' || noiseOver(up, ROCK_LAND.mountainMetres, seed + SALT.mountain) > ROCK_LAND.mountainAbove ? share : 0;
  return share * strewnAt(up, seed, land === 'canyon' ? ROCK_LAND.canyonStrews : 0);
}

const likeliest = (tier: TierName, up: Vec3, seed: number): number => Math.max(...Object.values(ROCK_TIERS[tier].share)) * (tier === 'giant' || tier === 'pillar' ? 1 : strewnAt(up, seed, ROCK_LAND.canyonStrews));

function kindFrom(weights: Weights, roll: number): RockKind {
  const kinds = Object.entries(weights) as readonly (readonly [RockKind, number])[];
  let left = roll * kinds.reduce((sum, [, weight]) => sum + weight, 0);
  return (kinds.find(([, weight]) => (left -= weight) <= 0) ?? kinds[0]!)[0];
}

interface Plot {
  readonly tier: TierName;
  readonly grid: CellGrid;
  readonly cell: Cell;
  readonly planet: Planet;
  readonly models: readonly RockModel[];
  readonly isClear: Clearance;
  readonly mayTower: (up: Vec3) => boolean;
}

const isUnshared = (point: Vec3, seed: number): boolean => !isCactusLand(point, seed) && !inPillarField(point, seed, -ROCK_LAND.pillarMargin);

function mayReach(land: Land, planet: Planet): (point: Vec3) => boolean {
  return (point) => {
    const { sand, meadow, rock } = biomeAt(scale(point, surfaceRadius(planet, point)), point, planet.seed);
    return land === 'meadow' ? meadow + rock > ROCK_LAND.greenAtRim : sand > ROCK_LAND.purest;
  };
}

const roomBeside = (grid: CellGrid, reach: number): number => {
  const narrowest = ROCK_LAND.narrowestCell * (Math.PI / 2) * PLANET.radius * Math.sqrt(6 / grid.count);
  return Math.max(0, 0.5 - reach / narrowest);
};

function seatOf(planet: Planet, up: Vec3, reach: number): number {
  const rims = reach < ROCK_LAND.seat.from ? [1] : ROCK_LAND.seat.rims;
  const heights = rims.flatMap((share) => ringAround(up, reach * share, ROCK_LAND.seat.bearings).map((point) => surfaceRadius(planet, point) * dot(point, up)));
  return Math.min(surfaceRadius(planet, up), ...heights);
}

function rockIn({ tier, grid, cell, planet, models, isClear, mayTower }: Plot, attempt: number): Rock | undefined {
  const { seed } = planet;
  const { side, smallest, largest, rarity, steepest, margin, kinds, bearings } = ROCK_TIERS[tier];
  const roll = (which: number, turn: number): number => unitOf(hash3(cell.column, cell.row, cell.face * 8 + turn, seed + side * 8 + which));
  const middle = grid.pointIn(cell, 0.5, 0.5);
  if (roll(SALT.traits, 0) > likeliest(tier, middle, seed)) return undefined;
  const land = landAt(middle, seed);
  if (!land || roll(SALT.traits, 0) > shareAt(tier, land, middle, seed)) return undefined;
  if (land === 'meadow' && (tier === 'giant' || tier === 'pillar') && !mayTower(middle)) return undefined;
  const kind = kindFrom(kinds[land], roll(SALT.kind, attempt));
  const model = ROCK_NAMES.indexOf(kind) * ROCK_VARIANTS + Math.floor(roll(SALT.traits, 2) * ROCK_VARIANTS);
  const size = KEEPS_SIZE.has(kind) ? 1 : Math.max(smallest, (smallest + (largest - smallest) * roll(SALT.traits, 3) ** rarity) * ROCK_LAND.shrinks ** attempt);
  const reach = models[model]!.widest * size;
  const room = roomBeside(grid, reach);
  const up = grid.pointIn(cell, 0.5 + (roll(SALT.place, attempt) * 2 - 1) * room, 0.5 + (roll(SALT.place + 1, attempt) * 2 - 1) * room);
  const home = grid.indexOf(cell);
  const rim = [up, ...ringAround(up, reach, bearings)];
  if (rim.some((point) => grid.indexOf(grid.cellOf(point)) !== home) || !isClear(up, reach + margin)) return undefined;
  if (land !== 'meadow' && ![up, ...ringAround(up, reach + margin, ROCK_LAND.sharedBearings)].every((point) => isUnshared(point, seed))) return undefined;
  if (landAt(up, seed, surfaceRadius(planet, up)) === undefined || !ringAround(up, reach + margin, bearings).every(mayReach(land, planet))) return undefined;
  const heights = rim.map((point) => surfaceRadius(planet, point));
  const [lowest, highest] = [Math.min(...heights), Math.max(...heights)];
  if (lowest < AT_THE_SHORE || highest - lowest > steepest) return undefined;
  const [east, turn] = [anyPerpendicular(up), roll(SALT.turn, 0) * FULL_TURN];
  const north = cross(up, east);
  const ahead = normalize([0, 1, 2].map((axis) => east[axis]! * Math.cos(turn) + north[axis]! * Math.sin(turn)) as unknown as Vec3);
  return { kind, model, foot: scale(up, seatOf(planet, up, reach) - ROCK_KINDS[kind].sinks * size), up, ahead, aside: cross(ahead, up), size, reach, top: models[model]!.top * size, own: roll(SALT.turn, 1) };
}

function firstFitting(plot: Plot): Rock | undefined {
  for (let attempt = 0; attempt < ROCK_TIERS[plot.tier].attempts; attempt++) {
    const rock = rockIn(plot, attempt);
    if (rock) return rock;
  }
  return undefined;
}

function heightOn(rock: Rock, model: RockModel, direction: Vec3): number {
  const base = length(rock.foot);
  const flat = sub(scale(direction, base / dot(direction, rock.up)), rock.foot);
  const [ahead, aside, spreads] = [dot(flat, rock.ahead) / rock.size, dot(flat, rock.aside) / rock.size, rock.size / base];
  const stone = rockTopAt(model, ahead, aside, spreads);
  const top = rock.kind === 'temple' ? Math.max(stone, treadAt(ahead, aside, spreads), shrineTopAt(ahead * (1 + CARVED_STAIR.tall * spreads), aside * (1 + CARVED_STAIR.tall * spreads))) : stone;
  return top === NO_ROCK ? NO_ROCK : (base + top * rock.size) / dot(direction, rock.up);
}

export function placeOn({ foot, up, ahead, aside, size }: Pick<Rock, 'foot' | 'up' | 'ahead' | 'aside' | 'size'>, [x, y, z]: Vec3): Vec3 {
  return [0, 1, 2].map((axis) => foot[axis]! + (ahead[axis]! * x + up[axis]! * y + aside[axis]! * z) * size) as unknown as Vec3;
}

function footOfStair(rock: Rock, before: number): { readonly at: Vec3; readonly toward: Vec3 } {
  const middle = stairMiddle(0);
  return { at: normalize(placeOn(rock, [middle, 0, -before])), toward: normalize(placeOn(rock, [middle, 0, 1])) };
}

interface Layer {
  readonly grid: CellGrid;
  readonly slots: Map<number, Rock>;
}

export type StrewnRocks = readonly (readonly Rock[])[];

function rockNearIn(layers: readonly Layer[], direction: Vec3, metres: number): Rock | undefined {
  const points = metres > 0 ? [direction, ...ringAround(direction, metres, 8)] : [direction];
  for (const { grid, slots } of layers) {
    for (const point of points) {
      const rock = slots.get(grid.indexOf(grid.cellOf(point)));
      if (rock && metresBetween(rock.up, direction) < rock.reach + metres) return rock;
    }
  }
  return undefined;
}

export function* strewRocksPatiently(planet: Planet, models: readonly RockModel[], isClear: Clearance, mayTower: (up: Vec3) => boolean = () => true): Patient<StrewnRocks> {
  const layers: Layer[] = [];
  const isFree: Clearance = (direction, metres) => !rockNearIn(layers, direction, metres) && isClear(direction, metres);
  for (const tier of TIER_NAMES) {
    const { side } = ROCK_TIERS[tier];
    const grid = createCellGrid(side);
    const slots = new Map<number, Rock>();
    for (let face = 0; face < 6; face++) {
      for (let row = 0; row < side; row++) {
        for (let column = 0; column < side; column++) {
          const cell = { face, column, row };
          const rock = firstFitting({ tier, grid, cell, planet, models, isClear: isFree, mayTower });
          if (rock) slots.set(grid.indexOf(cell), rock);
          yield;
        }
      }
    }
    layers.push({ grid, slots });
  }
  return layers.map(({ slots }) => [...slots.values()]);
}

export const createRocks = (planet: Planet, isClear: Clearance, mayTower?: (up: Vec3) => boolean): Rocks => {
  const models = rockModels(planet.seed);
  return rocksFrom(planet, models, hurried(strewRocksPatiently(planet, models, isClear, mayTower)), isClear);
};

export function rocksFrom(planet: Planet, models: readonly RockModel[], strewn: StrewnRocks, isClear: Clearance): Rocks {
  const { seed } = planet;
  const layers = TIER_NAMES.map((tier, index): Layer => {
    const grid = createCellGrid(ROCK_TIERS[tier].side);
    return { grid, slots: new Map(strewn[index]!.map((rock) => [grid.indexOf(grid.cellOf(rock.up)), rock])) };
  });
  const rockNear = (direction: Vec3, metres: number): Rock | undefined => rockNearIn(layers, direction, metres);
  const topAt = (direction: Vec3, spot: FaceSpot = faceSpotOf(direction)): number => {
    let highest = NO_ROCK;
    for (const { grid, slots } of layers) {
      const rock = slots.get(grid.indexAt(spot));
      if (rock && rock.reach >= ROCK_LAND.solidFrom && metresBetween(rock.up, direction) < rock.reach) highest = Math.max(highest, heightOn(rock, models[rock.model]!, direction));
    }
    return highest;
  };
  const all = strewn.flat();
  return {
    all,
    models,
    topAt,
    holds: (point) => {
      const radius = length(point);
      return radius < HIGHEST && radius < topAt(scale(point, 1 / radius));
    },
    near: (direction, metres) => rockNear(direction, metres) !== undefined,
    crowdsTrees: (direction, metres) => rockNear(direction, metres) !== undefined || rockNear(direction, metres + ROCK_LAND.gladeMetres)?.kind === 'temple',
    viewOf: (scenery, from) => {
      const towering = all.filter(({ kind }) => ROCK_KINDS[kind].reach > ROCK_VIEW.towers);
      const pillars = strewn[TIER_NAMES.indexOf('pillar')]!;
      const crowd = ({ up }: Rock, others: readonly Rock[]): number => others.filter((other) => metresBetween(up, other.up) < ROCK_VIEW.crowdMetres).length;
      const nearest = towering.filter((rock) => (scenery === 'canyon' ? rock.kind === 'mesa' && crowd(rock, towering) >= ROCK_VIEW.crowd : rock.kind === 'temple' && crowd(rock, pillars) >= ROCK_VIEW.pillars)).sort((a, b) => dot(b.up, from) - dot(a.up, from));
      const suits = (point: Vec3, rock: Rock): boolean => landAt(point, seed, surfaceRadius(planet, point)) === landAt(rock.up, seed) && (scenery === 'canyon' || groveAt(point, seed) < ROCK_VIEW.thinWood) && !rockNear(point, ROCK_VIEW.openMetres) && isClear(point, ROCK_VIEW.openMetres) && surfaceRadius(planet, point) > AT_THE_SHORE;
      const isOpenWay = (from: Vec3, to: Vec3): boolean => {
        const steps = Math.ceil(metresBetween(from, to) / ROCK_VIEW.wayStep);
        return Array.from({ length: steps }, (_, step) => normalize(add(scale(from, 1 - step / steps), scale(to, step / steps)))).every((point) => !rockNear(point, 1) && (scenery === 'temple' || groveAt(point, seed) < ROCK_VIEW.thinWood) && surfaceRadius(planet, point) > AT_THE_SHORE);
      };
      const stairIsOpen = (rock: Rock): boolean => surfaceRadius(planet, footOfStair(rock, 2).at) - length(rock.foot) < ROCK_VIEW.stairBuried;
      if (scenery === 'temple') {
        const ways = ROCK_VIEW.beforeStair.flatMap((metres) => nearest.filter(stairIsOpen).map((rock) => ({ ...footOfStair(rock, metres), before: footOfStair(rock, ROCK_VIEW.beforeStair.at(-1)!).at })));
        const [nearestFoot] = nearest.map((rock) => footOfStair(rock, ROCK_VIEW.beforeStair.at(-1)!));
        return ways.find(({ at, before }) => isOpenWay(at, before)) ?? nearestFoot;
      }
      const views = ROCK_VIEW.backMetres[scenery].flatMap((back) => nearest.flatMap((rock) => ringAround(rock.up, rock.reach + back).filter((point) => suits(point, rock)).map((at) => ({ at, toward: rock.up }))));
      return views.find(({ at, toward }) => scenery === 'canyon' || isOpenWay(at, normalize(add(scale(at, 0.4), scale(toward, 0.6))))) ?? views[0];
    },
    clearOf: (direction, metres = 0) => {
      const rock = rockNear(direction, metres);
      if (!rock) return direction;
      const away = sub(direction, scale(rock.up, dot(direction, rock.up)));
      const toward = length(away) > 1e-6 ? normalize(away) : rock.ahead;
      const angle = (rock.reach + metres + ROCK_LAND.besideMetres) / PLANET.radius;
      return normalize([0, 1, 2].map((axis) => rock.up[axis]! * Math.cos(angle) + toward[axis]! * Math.sin(angle)) as unknown as Vec3);
    },
  };
}
