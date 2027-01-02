/** @central Where every rock of the world stands. Four tiers of cells cover the planet: giants, the pillars of the meadow, large rocks and small ones, each rock wholly inside its own cell, so that one look at one cell per tier tells what stands at a point. A rock is only planted where its whole foot is clear of gardens, sanctuaries, water, pillars, bare sand and whatever else the caller keeps free, and where no larger rock already stands. ROCK_TIERS holds how many and how large, ROCK_LAND where they gather. `topAt` is the plain body, by which ways, stairs and trees are planned; `feltAt` is the stone with all its layers (rock-skin.ts), as it is drawn and as feet, hands and wings meet it, or the plain body for as long as that stone has not been laid. No question lays any: `layAhead` and `readyAround` do, and `takeStone` takes what a thread has made. */
import { createGathering, isWithin, type LayeredBody, placed } from '../mappings/collision/index.ts';
import { hurried, type Patient } from '../math/patience.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { type Cell, type CellGrid, createCellGrid } from './cell-grid.ts';
import { faceSpotOf, type FaceSpot } from './cube-sphere.ts';
import { type Clearance, groveAt } from './forest.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';
import { ringAround } from './places.ts';
import type { BiomeRules } from './placement-rules.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { NO_ROCK, ROCK_KINDS, ROCK_NAMES, ROCK_VARIANTS, type RockKind, type RockModel, rockModels, rockTopAt } from './rock-shapes.ts';
import { type RockSkin, rockSkin } from './rock-skin.ts';
import { inPillarField } from './sand-landmarks.ts';
import { isBareSand, isCanyon } from './sand-land.ts';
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
  besideMetres: 0.8,
  canyonStrews: 0.2,
  narrowestCell: 0.72,
  shrinks: 0.9,
  remembersCells: 400,
  laidWithin: 12,
  looksAgainAfter: 2,
} as const;

export const ROCK_VIEW = { towers: 9, crowdMetres: 85, crowd: 4, pillars: 6, backMetres: { canyon: [26], mountain: [58, 70, 48, 38, 31, 24] }, openMetres: 4, thinWood: 0.35, openShare: 0.4, wayStep: 3 } as const;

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

const STONES: Readonly<Record<Land, Weights>> = { canyon: { meteor: 1 }, sand: { meteor: 1 }, meadow: { boulder: 1 } };

export const ROCK_TIERS = {
  giant: { side: 14, smallest: 0.55, largest: 1.12, rarity: 1, steepest: 14, margin: 3, attempts: 8, bearings: 10, share: { canyon: 0.94, sand: 0.12, meadow: 0.75 }, kinds: { canyon: { mesa: 5, butte: 3, spire: 2 }, sand: { butte: 1, spire: 2 }, meadow: { bluff: 1 } } },
  pillar: { side: 42, smallest: 0.42, largest: 1.16, rarity: 1.1, steepest: 9, margin: 0.7, attempts: 9, bearings: 8, share: { canyon: 0, sand: 0, meadow: 0.92 }, kinds: { canyon: {}, sand: {}, meadow: { pillar: 3, bluff: 1.3 } } },
  large: { side: 48, smallest: 0.9, largest: 4.6, rarity: 2.6, steepest: 1.6, margin: 1.2, attempts: 2, bearings: 6, share: { canyon: 0.4, sand: 0.5, meadow: 0.34 }, kinds: STONES },
  small: { side: 150, smallest: 0.12, largest: 1, rarity: 2.4, steepest: 0.8, margin: 0.5, attempts: 1, bearings: 0, share: { canyon: 0.3, sand: 0.4, meadow: 0.26 }, kinds: STONES },
} as const satisfies Readonly<Record<string, RockTier>>;

const HIGHEST = PLANET.radius + PLANET.terrainCeiling + 40;

export const STONE_FIELDS: BiomeRules = {
  borders: [],
  elements: { stone: { room: { stem: 1, spread: 1, from: 0, to: 1 }, suits: [({ wet }) => wet === 0] } },
};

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
  readonly skins: readonly RockSkin[];
  readonly topAt: (direction: Vec3, spot?: FaceSpot) => number;
  readonly feltAt: (direction: Vec3, spot?: FaceSpot) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly mayHold: (point: Vec3) => boolean;
  readonly hullAt: (at: Vec3) => LayeredBody;
  readonly bears: (point: Vec3) => boolean;
  readonly layAhead: (at: Vec3) => void;
  readonly readyAround: (at: Vec3) => Patient<void>;
  readonly takeStone: (model: number, columns: Float32Array) => void;
  readonly near: Clearance;
  readonly crowdsTrees: Clearance;
  readonly clearOf: (direction: Vec3, metres?: number) => Vec3;
  readonly viewOf: (scenery: Scenery, from: Vec3) => { readonly at: Vec3; readonly toward: Vec3 } | undefined;
}

export type Scenery = 'canyon' | 'mountain';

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

const isUnshared = (point: Vec3, seed: number): boolean => !isBareSand(point, seed) && !inPillarField(point, seed, -ROCK_LAND.pillarMargin);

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
  const size = Math.max(smallest, (smallest + (largest - smallest) * roll(SALT.traits, 3) ** rarity) * ROCK_LAND.shrinks ** attempt);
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

type StoneTop = (model: number, ahead: number, aside: number, spreads: number) => number;

function heightOn(rock: Rock, stoneTop: StoneTop, direction: Vec3): number {
  const base = length(rock.foot);
  const flat = sub(scale(direction, base / dot(direction, rock.up)), rock.foot);
  const [ahead, aside, spreads] = [dot(flat, rock.ahead) / rock.size, dot(flat, rock.aside) / rock.size, rock.size / base];
  const top = stoneTop(rock.model, ahead, aside, spreads);
  return top === NO_ROCK ? NO_ROCK : (base + top * rock.size) / dot(direction, rock.up);
}

export function placeOn({ foot, up, ahead, aside, size }: Pick<Rock, 'foot' | 'up' | 'ahead' | 'aside' | 'size'>, [x, y, z]: Vec3): Vec3 {
  return [0, 1, 2].map((axis) => foot[axis]! + (ahead[axis]! * x + up[axis]! * y + aside[axis]! * z) * size) as unknown as Vec3;
}

interface Layer {
  readonly grid: CellGrid;
  readonly slots: Map<number, Rock>;
}

const BARE: readonly Rock[] = [];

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
  const highestBy = (stoneTop: StoneTop) => (direction: Vec3, spot: FaceSpot = faceSpotOf(direction)): number => {
    let highest = NO_ROCK;
    for (const { grid, slots } of layers) {
      const rock = slots.get(grid.indexAt(spot));
      if (rock && rock.reach >= ROCK_LAND.solidFrom && metresBetween(rock.up, direction) < rock.reach) highest = Math.max(highest, heightOn(rock, stoneTop, direction));
    }
    return highest;
  };
  const plainTop = highestBy((model, ...foot) => rockTopAt(models[model]!, ...foot));
  const skins = models.map((model) => rockSkin(model, seed));
  const feltTop = highestBy((model, ...foot) => skins[model]!.topAt(...foot));
  let feltLast: { readonly direction: Vec3; readonly top: number } | undefined;
  const feltAt = (direction: Vec3, spot?: FaceSpot): number => {
    if (feltLast?.direction !== direction) feltLast = { direction, top: feltTop(direction, spot) };
    return feltLast.top;
  };
  const all = strewn.flat();
  const standing = new Map<string, readonly Rock[]>();
  const standingAt = (at: Vec3): readonly Rock[] => {
    const spot = faceSpotOf(scale(at, 1 / length(at)));
    const cells = layers.map(({ grid }) => grid.indexAt(spot));
    const found = layers.flatMap(({ slots }, tier) => slots.get(cells[tier]!) ?? []).filter(({ reach }) => reach >= ROCK_LAND.solidFrom);
    if (found.length === 0) return BARE;
    const key = cells.join();
    const known = standing.get(key) ?? found;
    if (standing.size >= ROCK_LAND.remembersCells) standing.clear();
    standing.set(key, known);
    return known;
  };
  const gathered = (made: 'body' | 'hull'): ((at: Vec3) => LayeredBody) => createGathering(standingAt, ({ model, foot, up, ahead, aside, size }: Rock) => placed(skins[model]![made], { at: foot, ahead, up, aside, size }));
  const [bodyAt, hullAt] = [gathered('body'), gathered('hull')];
  const around = (at: Vec3): readonly Rock[] => {
    const direction = normalize(at);
    const points = [direction, ...ringAround(direction, ROCK_LAND.laidWithin, 8)];
    const met = layers.flatMap(({ grid, slots }) => points.flatMap((point) => slots.get(grid.indexOf(grid.cellOf(point))) ?? []));
    return [...new Set(met)].filter(({ up, reach }) => reach >= ROCK_LAND.solidFrom && metresBetween(up, direction) < reach + ROCK_LAND.laidWithin);
  };
  let lookedLast: { readonly from: Vec3; readonly unlaid: Set<Rock> } | undefined;
  const layFacing = (rock: Rock, at: Vec3): boolean => {
    const away = sub(at, rock.foot);
    const isLaying = skins[rock.model]!.layToward(dot(away, rock.ahead) / rock.size, dot(away, rock.aside) / rock.size, ROCK_LAND.laidWithin / rock.size);
    if (isLaying) standing.clear();
    return isLaying;
  };
  const layAhead = (at: Vec3): void => {
    if (!lookedLast || distanceBetween(lookedLast.from, at) > ROCK_LAND.looksAgainAfter) lookedLast = { from: at, unlaid: new Set(around(at)) };
    const [rock] = lookedLast.unlaid;
    if (rock && !layFacing(rock, at)) lookedLast.unlaid.delete(rock);
  };
  const isInAny = (bodiesAt: (at: Vec3) => LayeredBody) => (point: Vec3): boolean => length(point) < HIGHEST && isWithin(bodiesAt(point), point);
  return {
    all,
    models,
    skins,
    topAt: plainTop,
    feltAt,
    hullAt,
    holds: isInAny(bodyAt),
    mayHold: (point) => length(point) < HIGHEST && plainTop(normalize(point)) > length(point),
    bears: isInAny(hullAt),
    layAhead,
    readyAround: function* (at) {
      for (const rock of around(at)) while (layFacing(rock, at)) yield;
    },
    takeStone: (model, columns) => {
      skins[model]!.take(columns);
      standing.clear();
    },
    near: (direction, metres) => rockNear(direction, metres) !== undefined,
    crowdsTrees: (direction, metres) => rockNear(direction, metres) !== undefined,
    viewOf: (scenery, from) => {
      const towering = all.filter(({ kind }) => ROCK_KINDS[kind].reach > ROCK_VIEW.towers);
      const pillars = strewn[TIER_NAMES.indexOf('pillar')]!;
      const crowd = ({ up }: Rock, others: readonly Rock[]): number => others.filter((other) => metresBetween(up, other.up) < ROCK_VIEW.crowdMetres).length;
      const seenAs = scenery === 'canyon' ? towering.filter((rock) => rock.kind === 'mesa' && crowd(rock, towering) >= ROCK_VIEW.crowd) : all.filter((rock) => rock.kind === 'bluff' && crowd(rock, pillars) >= ROCK_VIEW.pillars);
      const nearest = seenAs.sort((a, b) => dot(b.up, from) - dot(a.up, from));
      const suits = (point: Vec3, rock: Rock): boolean => (scenery === 'canyon' ? landAt(point, seed, surfaceRadius(planet, point)) === landAt(rock.up, seed) : groveAt(point, seed) < ROCK_VIEW.thinWood) && !rockNear(point, ROCK_VIEW.openMetres) && isClear(point, ROCK_VIEW.openMetres) && surfaceRadius(planet, point) > AT_THE_SHORE;
      const isOpenWay = (from: Vec3, to: Vec3): boolean => {
        const steps = Math.ceil(metresBetween(from, to) / ROCK_VIEW.wayStep);
        return Array.from({ length: steps }, (_, step) => normalize(add(scale(from, 1 - step / steps), scale(to, step / steps)))).every((point, step) => !rockNear(point, 1) && (step > steps * ROCK_VIEW.openShare || groveAt(point, seed) < ROCK_VIEW.thinWood) && surfaceRadius(planet, point) > AT_THE_SHORE);
      };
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
