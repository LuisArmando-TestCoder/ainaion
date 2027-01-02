/** @central The woods of a round planet, sown plot by plot from its recipe's `biomes`. Every plot is worked out from the seed alone, in any order, and still nothing collides, not even across the line between two plots: of two plants that want the same room the one of higher rank keeps it, and a rank belongs to the plant and not to the order of sowing. The recipe's `layers` thin each kind, and a kind that they leave out of a plot is not even proposed there. First comes what stands, the trees, stones and shrubs, and then what grows low between them. Where the woods begin beside another land the low plants arrive first and the trees after them, few and small at the rim and then more and larger. An old tree also learns how far its crown may reach on every side, half of the way to each neighbour less a gap. */
import { FALLEN_OAK, laidDown, type Lying, nearestOnLog } from './fallen-oak.ts';
import { add, anyPerpendicular, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { hurried, inTurns, mappedPatiently, type Awaiting, type Patient, WAITS } from '../../math/patience.ts';
import { type Cell, createCellGrid } from '../cell-grid.ts';
import { gradientNoiseDerivative3 } from '../noise.ts';
import { apartIn, type BiomeRules, type ElementRule, type Grown, sowingOrder } from '../placement-rules.ts';
import { handedDown, type Place } from '../../mappings/places/index.ts';
import { landPlaceAt } from '../land-place.ts';
import { ageAt, GROWN_UP, statureAt, TREE_HABIT } from '../plant-age.ts';
import { livedOwn, livedVariant } from '../tree-lives.ts';
import { apartBy, type PlantRoom, roomBetween, roomGrown, roomReach } from '../plant-spacing.ts';
import { type Planet, seaRadiusOf, surfaceRadius } from '../planet.ts';
import type { PlanetPlan } from '../planet-recipe.ts';
import { diceOf } from '../sanctuary-plan.ts';
import { banksPatiently, type OnBank } from '../rivers/index.ts';
import { FULL_TURN } from '../turns.ts';
import { layerAt, shareBeside } from '../vegetation-layers.ts';
import { OLD_TREE } from './biomes.ts';
import { CROWN_ROOM } from './crown-room.ts';
import { createFarWoods, FAR_WOODS, type FarWoods } from './far-woods.ts';
import { frontierAt } from './frontier.ts';
import { GROUND_MAP } from '../ground-map.ts';
import { countryAt, HABITAT, HABITATS, type Sowing, type WoodName } from './habitats.ts';
import { pleases, type Site } from './sowing.ts';
import { tallestAt } from './tall-groves.ts';
import { aheadOf } from './stance.ts';
import { shareBesideWay, WAYSIDE } from './wayside.ts';
import { isWoodStone, woodStone } from './wood-stones.ts';

export const CARPET = { apart: 0.62, fits: 0.24, fullest: 0.94, lavish: 3, salt: 900 } as const;

export interface Arrival {
  readonly fullAt: number;
  readonly smallest: number;
  readonly surveyed: number;
}

export const ARRIVES = { low: { fullAt: 0.22, smallest: 0.6, surveyed: 20 }, standing: { fullAt: 1, smallest: 0.4, surveyed: 8 } } as const satisfies Readonly<Record<string, Arrival>>;

export const WOODS = { plotMetres: 20, trailMetres: 34, trailSalt: 420, trailFlattest: 1e-3, luck: 0.15, seenFrom: 0.9, stride: 24, tendsAfter: 5, reach: { standing: 230, low: 46 },  slopeProbe: 0.6, tallFrom: 2.4, hardFrom: 0.7, crownGap: 0.34, greenFrom: 0.15, greenTo: 0.7, stemSquare: 2, standsKept: 48, shadeFrom: 1.6, shadeTo: 5, sees: 26, leastShare: 0.004, crowded: 0.6, ages: 0.8, remembers: 2600, keepsWithin: 300, jumps: 60, looksAhead: 4, asksAtOnce: 12, besideWithin: { standing: 20, low: 10 }, readyWithin: { standing: 60, low: 28 }, sizes: [0.3, 0.8, 3, 40], ranks: 64 } as const;

const SURVEY = { toTrail: 0, toTrunk: 1, wet: 2, slope: 3, first: 4 } as const;

export interface WoodPlant extends Grown {
  readonly wood: WoodName;
  readonly up: Vec3;
  readonly foot: Vec3;
  readonly wide: number;
  readonly full: number;
  readonly own: number;
  readonly crown?: readonly number[];
}

export type Storey = 'standing' | 'low';

export interface WoodPlot {
  readonly middle: Vec3;
  readonly reach: number;
  readonly plants: readonly WoodPlant[];
}

export interface PlotAsk {
  readonly up: Vec3;
  readonly storey: Storey;
}

export interface WoodGrounds {
  readonly isClear: (up: Vec3, metres: number) => boolean;
  readonly pathMetres: (up: Vec3) => number;
  readonly askBeside?: ((ask: PlotAsk) => Promise<WoodPlot>) | undefined;
}

export interface PlanetWoods {
  readonly isAround: (eye: Vec3) => boolean;
  readonly names: readonly WoodName[];
  readonly plotsNear: (up: Vec3, metres: number) => readonly number[];
  readonly plotAt: (plot: number, storey: Storey) => WoodPlot;
  readonly grownAt: (plot: number, storey: Storey) => WoodPlot | undefined;
  readonly growPatiently: (plot: number, storey: Storey) => Patient<WoodPlot>;
  readonly trailMetres: (up: Vec3) => number;
  readonly wayMetres: (up: Vec3) => number;
  readonly growthWanted: (up: Vec3, seconds?: number) => Awaiting<void> | undefined;
  readonly isBehind: () => boolean;
  readonly isReady: (up: Vec3) => boolean;
  readonly growBefore: (up: Vec3) => Awaiting<void>;
  readonly growAhead: (up: Vec3) => Awaiting<void>;
  readonly growNear: (up: Vec3, metres: number) => Awaiting<void>;
  readonly growReady: (up: Vec3) => Awaiting<void>;
  readonly growInLulls: (up: Vec3) => Awaiting<void>;
  readonly plotUnder: (up: Vec3) => number;
  readonly thickness: (up: Vec3) => number;
  readonly far: FarWoods;
  readonly trunkAt: (up: Vec3) => WoodPlant | undefined;
  readonly trunksNear: (position: Vec3, metres: number) => readonly { readonly foot: Vec3; readonly radius: number }[];
  readonly treesNear: (position: Vec3) => readonly WoodPlant[];
  readonly trunkWithin: (up: Vec3, metres: number) => WoodPlant | undefined;
  readonly topAt: (up: Vec3) => number;
  readonly fallenNear: (position: Vec3, metres: number) => readonly WoodPlant[];
  readonly lyingOf: (plant: WoodPlant) => Lying | undefined;
  readonly lay: (plant: WoodPlant, lying: Lying) => void;
}

interface Hopeful {
  readonly wood: WoodName;
  readonly kind: string;
  readonly size: number;
  readonly wide: number;
  readonly full: number;
  readonly up: Vec3;
  readonly spot: Vec3;
  readonly room: PlantRoom;
  readonly rule: ElementRule;
  readonly rank: number;
  readonly own: number;
}

interface Survey {
  readonly present: readonly WoodName[];
  readonly mostOf: (wood: WoodName, kind: string) => number;
  readonly pairedAt: (kind: string, aside: number, down: number) => number;
  readonly shareAt: (wood: WoodName, aside: number, down: number) => number;
  readonly youngAt: (wood: WoodName, aside: number, down: number) => number;
  readonly siteAt: (spot: Vec3, aside: number, down: number) => Site;
}

interface Part {
  readonly wood: WoodName;
  readonly kind: string;
  readonly rule: ElementRule;
  readonly sown: Sowing;
  readonly rank: number;
  readonly salt: number;
}

const FALLEN = 'fallenOak';
const NO_TREES: readonly WoodPlant[] = [];

interface Stem {
  readonly plant: WoodPlant;
  readonly spot: Vec3;
  readonly stem: number;
}

interface Stand {
  readonly grown: number;
  readonly trees: readonly WoodPlant[];
  readonly stemsAt: (spot: Vec3) => WoodPlant | undefined;
}

function stemSquares(stems: readonly Stem[]): Stand['stemsAt'] {
  const squares = new Map<number, Stem[]>();
  const squareOf = (metres: number): number => Math.floor(metres / WOODS.stemSquare);
  const keyOf = (i: number, j: number, k: number): number => (i * 92821 + j) * 92821 + k;
  for (const one of stems) {
    const [least, most] = [-one.stem, one.stem].map((by) => one.spot.map((metres) => squareOf(metres + by))) as [number[], number[]];
    for (let i = least[0]!; i <= most[0]!; i++) for (let j = least[1]!; j <= most[1]!; j++) for (let k = least[2]!; k <= most[2]!; k++) {
      const square = squares.get(keyOf(i, j, k));
      if (square) square.push(one);
      else squares.set(keyOf(i, j, k), [one]);
    }
  }
  return (spot) => squares.get(keyOf(squareOf(spot[0]), squareOf(spot[1]), squareOf(spot[2])))?.find((one) => apartBy(one.spot, spot) < one.stem)?.plant;
}
const isWoodName = (name: string): name is WoodName => name in HABITAT;
export const hasWoods = (biomes: Readonly<Record<string, BiomeRules>>): boolean => Object.keys(biomes).some(isWoodName);

export function trailMetresOf({ seed, recipe: { shape: { radius }, trails, grasslands } }: PlanetPlan): (up: Vec3) => number {
  const across = radius / WOODS.trailMetres;
  return (up) => {
    const walked = trails?.metres.measure(up, seed) ?? -1;
    if (walked >= 0) return walked;
    const [here, ...steep] = gradientNoiseDerivative3(up[0] * across, up[1] * across, up[2] * across, seed + WOODS.trailSalt);
    return Math.abs(here) / Math.max(length(tangentPart(steep, up)) / WOODS.trailMetres, WOODS.trailFlattest) + (grasslands?.measure(up, seed) ?? 0) * GROUND_MAP.reach;
  };
}

function partsOf(biomes: Readonly<Record<string, BiomeRules>>): Readonly<Record<Storey | 'carpet', readonly Part[]>> {
  const all = Object.entries(biomes).flatMap(([wood, rules], turn) => {
    if (!isWoodName(wood)) return [];
    const { sown, fillsGaps } = HABITAT[wood];
    const yieldsTo = fillsGaps ? WOODS.ranks : 0;
    return sowingOrder(rules.elements).flatMap((kind, rank): Part[] => (sown[kind] ? [{ wood, kind, rule: rules.elements[kind]!, sown: sown[kind], rank: yieldsTo + rank, salt: turn * WOODS.ranks + rank }] : []));
  });
  const isHost = ({ wood, kind }: Part): boolean => all.some((other) => other.wood === wood && other.rule.needs?.kind === kind);
  const stands = (part: Part): boolean => part.rule.room.to >= WOODS.tallFrom || part.rule.room.stem >= WOODS.hardFrom || isHost(part);
  const low = all.filter((part) => !stands(part));
  const fits = ({ rule, sown: { sizes: [, most] } }: Part): boolean => roomReach(rule.room) * most <= CARPET.fits && !rule.needs;
  return { standing: all.filter(stands), low: low.filter((part) => !fits(part)), carpet: low.filter(fits) };
}

export function crownAmong(at: Vec3, up: Vec3, reach: number, others: readonly { readonly spot: Vec3; readonly reach: number }[]): readonly number[] {
  const east = anyPerpendicular(up);
  const north = cross(up, east);
  const near = others.map(({ spot, reach: far }) => {
    const [x, z] = [dot(sub(spot, at), east), dot(sub(spot, at), north)];
    const apart = Math.hypot(x, z);
    return { apart, facing: Math.atan2(z, x), half: (apart * reach) / (reach + far) - WOODS.crownGap / 2 };
  }).filter(({ apart }) => apart > 1e-3);
  return Array.from({ length: CROWN_ROOM.sectors }, (_, sector) => {
    const angle = (sector / CROWN_ROOM.sectors) * FULL_TURN;
    return near.reduce((least, { facing, half }) => {
      const along = Math.cos(angle - facing);
      return along > 0 ? Math.min(least, Math.max(half, 0) / along) : least;
    }, reach);
  });
}

type Meets = (one: Hopeful, agrees: (other: Hopeful) => boolean) => boolean;

function meetingsWith(rivals: readonly Hopeful[], gap: number): Meets {
  const sizes = WOODS.sizes.map((most, index) => {
    const alike = rivals.filter(({ room }) => roomReach(room) <= most && roomReach(room) > (WOODS.sizes[index - 1] ?? 0));
    const reach = Math.max(0, ...alike.map(({ room }) => roomReach(room))) + gap;
    const cell = Math.max(WOODS.sizes[0], reach);
    const squares = new Map<number, Hopeful[]>();
    const keyOf = (i: number, j: number, k: number): number => (i * 92821 + j) * 92821 + k;
    alike.forEach((rival) => {
      const [x, y, z] = rival.spot;
      const key = keyOf(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell));
      const square = squares.get(key);
      if (square) square.push(rival);
      else squares.set(key, [rival]);
    });
    return { reach, cell, squares, keyOf };
  }).filter(({ squares }) => squares.size > 0);
  return ({ spot: [x, y, z], room }, agrees) => sizes.some(({ reach, cell, squares, keyOf }) => {
    const away = roomReach(room) + reach;
    const [first, last] = [-away, away].map((by) => [Math.floor((x + by) / cell), Math.floor((y + by) / cell), Math.floor((z + by) / cell)] as const) as [Vec3, Vec3];
    for (let i = first[0]; i <= last[0]; i++) for (let j = first[1]; j <= last[1]; j++) for (let k = first[2]; k <= last[2]; k++) {
      if (squares.get(keyOf(i, j, k))?.some(agrees)) return true;
    }
    return false;
  });
}

export function createWoods(planet: Planet, { isClear, pathMetres, askBeside }: WoodGrounds): PlanetWoods {
  const { seed, recipe: { shape: { radius }, biomes = {}, layers = {}, woodsOpen, rivers, clearings, tallGroves, trails } } = planet;
  const grid = createCellGrid(Math.max(4, Math.round((radius * Math.PI) / 2 / WOODS.plotMetres)));
  const parts = partsOf(biomes);
  const bankParts = new Map(([['standing', parts.standing], ['low', [...parts.low, ...parts.carpet]]] as const).flatMap(([storey, all]) => all.map((part) => [`${storey} ${part.kind}`, part] as const)).reverse());
  const pairs = Object.values(layers);
  const names = Object.keys(biomes).filter(isWoodName);
  const wooded = names.filter((name) => HABITAT[name].inside);
  const apart = Object.fromEntries(names.map((name) => [name, apartIn(biomes[name]!)])) as Readonly<Record<WoodName, ReturnType<typeof apartIn>>>;
  const seaRadius = seaRadiusOf(planet);
  const toTrail = trailMetresOf(planet);
  const trailMetres = (up: Vec3): number => Math.min(toTrail(up), pathMetres(up));
  const wayMetres = (up: Vec3): number => {
    const beside = pathMetres(up);
    return Math.min(toTrail(up), beside < GROUND_MAP.reach ? beside : Number.POSITIVE_INFINITY, WAYSIDE.free + (trails?.metresFromBridges(up, seed) ?? Number.POSITIVE_INFINITY));
  };
  const cells = new Map<number, Cell>();
  const shelves = () => ({ hopeful: new Map<number, readonly Hopeful[]>(), plots: new Map<number, WoodPlot>() });
  const known = { standing: shelves(), low: shelves() };
  const settled = new Map<number, readonly Hopeful[]>();
  const undergrown = new Map<number, readonly Hopeful[]>();
  const surveys = new Map<number, Survey>();
  const lying = new WeakMap<WoodPlant, Lying>();

  let centre: Vec3 | undefined;
  const isKept = (plot: number): boolean => centre !== undefined && apartBy(middleOf(plot), centre) * radius < WOODS.keepsWithin;
  const forgetBeyond = (shelf: Map<number, unknown>): void => {
    if (shelf.size <= WOODS.remembers) return;
    for (const plot of shelf.keys()) {
      if (isKept(plot)) continue;
      shelf.delete(plot);
      return;
    }
  };

  function* remembered<Value>(shelf: Map<number, Value>, key: number, make: () => Patient<Value>): Patient<Value> {
    const found = shelf.get(key);
    if (found !== undefined) return found;
    const made = yield* make();
    shelf.set(key, made);
    forgetBeyond(shelf);
    return made;
  }

  function* gathered(plots: readonly number[], growing: (plot: number) => Patient<readonly Hopeful[]>): Patient<readonly Hopeful[]> {
    const all: (readonly Hopeful[])[] = [];
    for (const plot of plots) all.push(yield* growing(plot));
    return all.flat();
  }
  const indexOf = (cell: Cell): number => {
    const index = grid.indexOf(cell);
    cells.set(index, cell);
    return index;
  };
  const middleOf = (plot: number): Vec3 => grid.pointIn(cells.get(plot)!, 0.5, 0.5);
  const neighbours = new Map<number, readonly number[]>();
  const around = (plot: number): readonly number[] => {
    const found = neighbours.get(plot);
    if (found) return found;
    const cell = cells.get(plot)!;
    const near = [...new Set([plot, ...[-0.5, 0.5, 1.5].flatMap((aside) => [-0.5, 0.5, 1.5].map((down) => indexOf(grid.cellOf(grid.pointIn(cell, aside, down)))))])];
    neighbours.set(plot, near);
    return near;
  };

  const gap = Math.max(0, ...parts.standing.flatMap(({ rule: { keepsFrom = {}, needs } }) => [...Object.values(keepsFrom), needs?.within ?? 0]), ...parts.low.map(({ rule: { needs } }) => needs?.within ?? 0));

  const shareOf = (wood: WoodName, up: Vec3): { readonly share: number; readonly size: number } => {
    const country = countryAt(up, radius, seed);
    const at = (name: WoodName) => frontierAt(HABITAT[name].inside!(country), up[0] * radius, up[2] * radius, seed + HABITATS.salts[0], up[1] * radius);
    const { leavesTo, fillsGaps } = HABITAT[wood];
    if (fillsGaps) return { share: leavesTo && isWoodName(leavesTo) ? at(leavesTo).neighbour : 1, size: 1 };
    if (!HABITAT[wood].inside) return { share: wooded.reduce((share, name) => share * at(name).neighbour, 1), size: 1 };
    const { forest, size } = at(wood);
    return { share: forest, size };
  };

  const greenAt = (up: Vec3): number => {
    const { meadow } = planet.biomeAt(scale(up, surfaceRadius(planet, up)), up);
    return (1 - (clearings?.measure(up, seed) ?? 0)) * smoothstep(WOODS.greenFrom, WOODS.greenTo, meadow) * (rivers?.dry.measure(up, seed) ?? 1);
  };
  const openAt = (up: Vec3): number => woodsOpen?.measure(up, seed) ?? 1;

  const inGrove = (up: Vec3): number => tallGroves?.measure(up, seed) ?? 0;
  const thickness = (up: Vec3): number => (wooded.length === 0 ? 0 : wooded.reduce((most, wood) => Math.max(most, shareOf(wood, up).share), 0) * greenAt(up) * openAt(up));

  const far = createFarWoods({ seed, radius, wooded, inGrove, ruleOf: (wood, kind) => biomes[wood]!.elements[kind], shareOf: (wood, up) => shareOf(wood, up).share, layeredAt: (kind, up) => pairs.reduce((share, pair) => share * shareBeside(pair, kind, layerAt(pair, up, radius, seed)), 1), opennessAt: (up) => (isClear(up, FAR_WOODS.offBuilt) ? greenAt(up) * openAt(up) : 0), trailMetres: toTrail, groundAt: (up) => surfaceRadius(planet, up) });

  function* surveyed(plot: number, present: readonly WoodName[], trunks: readonly Hopeful[], { fullAt, smallest, surveyed: squares }: Arrival): Patient<Survey> {
    const cell = cells.get(plot)!;
    const side = squares + 1;
    const spots = yield* mappedPatiently(Array.from({ length: side * side }, (_, index) => index), (index) => {
      const up = grid.pointIn(cell, (index % side) / squares, Math.floor(index / side) / squares);
      const east = anyPerpendicular(up);
      const height = surfaceRadius(planet, up);
      const beside = (way: Vec3): number => (surfaceRadius(planet, normalize(add(up, scale(way, WOODS.slopeProbe / radius)))) - height) / WOODS.slopeProbe;
      const spot = scale(up, radius);
      const toTrunk = trunks.filter(({ kind }) => kind !== FALLEN).reduce<number>((least, trunk) => Math.min(least, apartBy(spot, trunk.spot) - trunk.room.stem), WOODS.sees);
      const open = openAt(up);
      const green = greenAt(up) * smoothstep(0, fullAt, open);
      const grown = smallest + (1 - smallest) * smoothstep(0, fullAt, open);
      const shares = present.map((wood) => shareOf(wood, up)).map(({ share, size }) => ({ share: share * green, size: size * grown }));
      return [trailMetres(up), toTrunk, height < seaRadius ? 1 : 1 - smoothstep(0, HABITATS.shoreMetres, height - seaRadius), Math.hypot(beside(east), beside(cross(up, east))), ...shares.flatMap(({ share, size }) => [share, size]), ...pairs.map((pair) => layerAt(pair, up, radius, seed))];
    }, WOODS.stride);
    const read = (field: number, aside: number, down: number): number => {
      const [x, y] = [aside * squares, down * squares];
      const [column, row] = [Math.min(squares - 1, Math.floor(x)), Math.min(squares - 1, Math.floor(y))];
      const at = (i: number, j: number): number => spots[(row + j) * side + column + i]![field]!;
      const [u, v] = [x - column, y - row];
      return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
    };
    const firstPair = SURVEY.first + 2 * present.length;
    const pairedShare = (kind: string, risenOf: (field: number) => number): number => pairs.reduce((share, pair, index) => (share > 0 ? share * shareBeside(pair, kind, risenOf(firstPair + index)) : 0), 1);
    return {
      mostOf: (wood: WoodName, kind: string): number => {
        const own = SURVEY.first + 2 * present.indexOf(wood);
        const widest = spots.reduce((most, spot) => Math.max(most, spot[own]!), 0);
        return widest * spots.reduce((most, spot) => (most < 1 ? Math.max(most, pairedShare(kind, (field) => spot[field]!)) : 1), 0);
      },
      pairedAt: (kind: string, aside: number, down: number): number => pairedShare(kind, (field) => read(field, aside, down)),
      present,
      shareAt: (wood: WoodName, aside: number, down: number): number => read(SURVEY.first + 2 * present.indexOf(wood), aside, down),
      youngAt: (wood: WoodName, aside: number, down: number): number => read(SURVEY.first + 2 * present.indexOf(wood) + 1, aside, down),
      siteAt: ([x, y, z]: Vec3, aside: number, down: number): Site => {
        const toTrunk = read(SURVEY.toTrunk, aside, down);
        return { x, y, z, toTrail: read(SURVEY.toTrail, aside, down), toTrunk, light: smoothstep(WOODS.shadeFrom, WOODS.shadeTo, toTrunk), wet: read(SURVEY.wet, aside, down), slope: read(SURVEY.slope, aside, down) };
      },
    };
  }

  const presentIn = (cell: Cell): readonly WoodName[] => {
    const open = [[0.5, 0.5], [0, 0], [0, 1], [1, 0], [1, 1]].map(([aside, down]) => grid.pointIn(cell, aside!, down!)).filter((up) => openAt(up) > 0);
    const reachesHere = (wood: WoodName): boolean => open.some((up) => shareOf(wood, up).share > WOODS.leastShare);
    return names.filter(reachesHere);
  };

  const underTrees = (plot: number): Patient<Survey> => remembered(surveys, plot, function* () {
    return yield* surveyed(plot, presentIn(cells.get(plot)!), yield* gathered(around(plot), standingIn), ARRIVES.low);
  });

  let banks: ReadonlyMap<number, readonly OnBank[]> | undefined;
  function* banksByPlot(): Patient<ReadonlyMap<number, readonly OnBank[]>> {
    if (banks) return banks;
    const sorted = new Map<number, OnBank[]>();
    for (const one of rivers && bankParts.size > 0 ? yield* banksPatiently(rivers, seed) : []) {
      const plot = indexOf(grid.cellOf(one.up));
      sorted.set(plot, [...(sorted.get(plot) ?? []), one]);
    }
    banks = sorted;
    return sorted;
  }
  const bankedIn = function* (plot: number, storey: Storey): Patient<readonly Hopeful[]> {
    return ((yield* banksByPlot()).get(plot) ?? []).flatMap(({ kind, up, size: wanted, own }): Hopeful[] => {
      const part = bankParts.get(`${storey} ${kind}`);
      if (!part) return [];
      const { wood, rule, rank } = part;
      const size = wanted * shareBesideWay(kind, rule.room, { tall: wanted, wide: wanted }, wayMetres(up));
      const room = roomGrown(rule.room, size);
      return size > 0 && isClear(up, room.stem) ? [{ wood, kind, size, wide: size, full: 1, up, spot: scale(up, radius), room, rule, rank: rank + own, own }] : [];
    });
  };

  const placeOf = (up: Vec3, { light, wet }: Site, { habit }: ElementRule, own: number): Place =>
    handedDown(landPlaceAt(planet, up), { damp: wet, shaded: WOODS.crowded * (1 - light), ...(habit && { aged: WOODS.ages * (2 * ageAt(scale(up, radius), own, seed) - 1) }) });

  const hopefulIn = (plot: number, storey: Storey): Patient<readonly Hopeful[]> => remembered(known[storey].hopeful, plot, function* () {
    const cell = cells.get(plot)!;
    if (presentIn(cell).length === 0) return yield* bankedIn(plot, storey);
    const { present, mostOf, pairedAt, shareAt, youngAt, siteAt } = storey === 'low' ? yield* underTrees(plot) : yield* surveyed(plot, presentIn(cell), [], ARRIVES.standing);
    const sownParts = yield* mappedPatiently(parts[storey].filter(({ wood }) => present.includes(wood)), ({ wood, kind, rule, sown: { sizes: [least, most], perSquare, likes }, rank, salt }) => {
      const dice = diceOf(seed + salt, plot);
      const thickest = mostOf(wood, kind);
      return Array.from({ length: Math.floor(perSquare * thickest * WOODS.plotMetres ** 2 + dice()) }).flatMap((): Hopeful[] => {
        const [aside, down, keeps, grows, own] = [dice(), dice(), dice() * thickest, dice(), dice()] as const;
        const share = shareAt(wood, aside, down) * pairedAt(kind, aside, down);
        if (keeps > share) return [];
        const up = grid.pointIn(cell, aside, down);
        const site = siteAt(scale(up, radius), aside, down);
        const pleased = pleases(likes, site);
        if (keeps > share * pleased || !rule.suits.every((agrees) => agrees(site))) return [];
        const spot = scale(up, radius);
        const { tall, wide, full } = rule.habit ? statureAt(rule.habit, ageAt(spot, own, seed)) : GROWN_UP;
        const wanted = (least + (most - least) * grows * (0.6 + 0.4 * pleased)) * youngAt(wood, aside, down);
        const grown = wanted * shareBesideWay(kind, rule.room, { tall: wanted * tall, wide: wanted * wide }, wayMetres(up));
        if (grown <= 0) return [];
        const room = roomGrown(rule.room, grown * tall, grown * wide);
        if (room.to > tallestAt(rule, () => inGrove(up))) return [];
        const yields = rule.habit ? (1 - wide / rule.habit.wide[1]) * (1 - own * WOODS.luck) : own;
        return isClear(up, room.stem) ? [{ wood, kind, size: grown * tall, wide: grown * wide, full, up, spot, room, rule, rank: rank + yields, own: storey === 'standing' ? livedOwn(placeOf(up, site, rule, own), own) : own }] : [];
      });
    }, 1);
    return [...(yield* bankedIn(plot, storey)), ...sownParts.flat()];
  });

  const metresApart = (a: Hopeful, b: Hopeful): number => (a.wood === b.wood ? apart[a.wood](a, b) : roomBetween(a.room, b.room));
  const outranks = (other: Hopeful, one: Hopeful): boolean => other.rank < one.rank || (other.rank === one.rank && other.own < one.own);
  const isApart = (one: Hopeful, other: Hopeful): boolean => apartBy(one.spot, other.spot) >= metresApart(one, other);

  function* sifted(all: readonly Hopeful[], isKept: (one: Hopeful) => boolean): Patient<readonly Hopeful[]> {
    const kept = yield* mappedPatiently(all, isKept, WOODS.stride);
    return all.filter((_, index) => kept[index]);
  }

  function* keptAmong(hopeful: readonly Hopeful[], rivals: readonly Hopeful[], widestGap: number): Patient<readonly Hopeful[]> {
    const meets = meetingsWith(rivals, widestGap);
    yield;
    return yield* sifted(hopeful, (one) => !meets(one, (other) => other !== one && outranks(other, one) && !isApart(one, other)));
  }

  const standingIn = (plot: number): Patient<readonly Hopeful[]> => remembered(settled, plot, function* () {
    return yield* keptAmong(yield* hopefulIn(plot, 'standing'), yield* gathered(around(plot), (near) => hopefulIn(near, 'standing')), gap);
  });

  function* carpetIn(plot: number): Patient<readonly Hopeful[]> {
    const cell = cells.get(plot)!;
    if (presentIn(cell).length === 0) return [];
    const { present, pairedAt, shareAt, youngAt, siteAt } = yield* underTrees(plot);
    const flora = parts.carpet.filter(({ wood }) => present.includes(wood));
    if (flora.length === 0) return [];
    const metres = Math.min(apartBy(grid.pointIn(cell, 0, 0.5), grid.pointIn(cell, 1, 0.5)), apartBy(grid.pointIn(cell, 0.5, 0), grid.pointIn(cell, 0.5, 1))) * radius;
    const side = Math.max(1, Math.floor(metres / CARPET.apart));
    const roomy = 0.5 - (CARPET.fits * side) / metres;
    const dice = diceOf(seed + CARPET.salt, plot);
    const sown = yield* mappedPatiently(Array.from({ length: side * side }, (_, index) => index), (index): Hopeful | undefined => {
      const [asideBy, downBy, which, grows, own] = [dice(), dice(), dice(), dice(), dice()] as const;
      const [aside, down] = [((index % side) + 0.5 + (2 * asideBy - 1) * roomy) / side, (Math.floor(index / side) + 0.5 + (2 * downBy - 1) * roomy) / side];
      const up = grid.pointIn(cell, aside, down);
      const spot = scale(up, radius);
      const site = siteAt(spot, aside, down);
      const shares = flora.map(({ wood, kind, sown: { likes }, rule }) => shareAt(wood, aside, down) * pairedAt(kind, aside, down) * (rule.suits.every((agrees) => agrees(site)) ? pleases(likes, site) : 0));
      const all = shares.reduce((sum, share) => sum + share, 0);
      const reached = (which * Math.max(all, 1 / CARPET.lavish)) / CARPET.fullest;
      const chosen = shares.reduce<{ readonly sum: number; readonly at?: number }>(({ sum, at }, share, kind) => ({ sum: sum + share, ...(at !== undefined ? { at } : reached < sum + share ? { at: kind } : {}) }), { sum: 0 }).at;
      if (chosen === undefined) return undefined;
      const { wood, kind, rule, sown: { sizes: [least, most] }, rank } = flora[chosen]!;
      const wanted = (least + (most - least) * grows) * youngAt(wood, aside, down);
      const size = wanted * shareBesideWay(kind, rule.room, { tall: wanted, wide: wanted }, wayMetres(up));
      if (size <= 0) return undefined;
      const room = roomGrown(rule.room, size);
      return isClear(up, room.stem) ? { wood, kind, size, wide: size, full: 1, up, spot, room, rule, rank: rank + own, own } : undefined;
    }, WOODS.stride);
    return sown.filter((one) => one !== undefined);
  }

  const largerIn = (plot: number): Patient<readonly Hopeful[]> => remembered(undergrown, plot, function* () {
    const meets = meetingsWith(yield* gathered(around(plot), standingIn), gap);
    const hasHost = (one: Hopeful): boolean => !one.rule.needs || meets(one, ({ wood, kind, spot }) => wood === one.wood && kind === one.rule.needs!.kind && apartBy(spot, one.spot) <= one.rule.needs!.within);
    const rivals = yield* gathered(around(plot), (near) => hopefulIn(near, 'low'));
    return yield* sifted(yield* keptAmong(yield* hopefulIn(plot, 'low'), rivals, 0), (one) => !meets(one, (other) => !isApart(one, other)) && hasHost(one));
  });

  function* lowIn(plot: number): Patient<readonly Hopeful[]> {
    const larger = yield* gathered(around(plot), largerIn);
    const [meetsStanding, meetsLarger] = [meetingsWith(yield* gathered(around(plot), standingIn), gap), meetingsWith(larger, 0)];
    const carpet = yield* sifted(yield* carpetIn(plot), (one) => ![meetsStanding, meetsLarger].some((meets) => meets(one, (other) => !isApart(one, other))));
    const logs = (yield* gathered(around(plot), standingIn)).filter(({ kind }) => kind === FALLEN).map(laid);
    return [...(yield* largerIn(plot)), ...carpet].filter(({ spot }) => logs.every((log) => nearestOnLog(log, spot).aside > log.girth + FALLEN_OAK.clears));
  }

  const laid = ({ up, own, size }: Pick<Hopeful, 'up' | 'own' | 'size'>): Lying => {
    const east = anyPerpendicular(up);
    const turn = own * FULL_TURN;
    const heading = add(scale(east, Math.cos(turn)), scale(cross(up, east), Math.sin(turn)));
    return laidDown(scale(up, surfaceRadius(planet, up)), heading, size, FALLEN_OAK.caught * own, (at) => surfaceRadius(planet, at));
  };

  const lyingOf = (plant: WoodPlant): Lying | undefined => {
    if (plant.kind !== FALLEN) return undefined;
    const found = lying.get(plant);
    if (found) return found;
    const first = laid(plant);
    lying.set(plant, first);
    return first;
  };

  const fallenNear = (position: Vec3, metres: number): readonly WoodPlant[] => {
    if (!isAround(position)) return [];
    const up = normalize(position);
    return plotsNear(up, metres).flatMap((plot) => known.standing.plots.get(plot)?.plants.filter(({ kind, up: at }) => kind === FALLEN && apartBy(at, up) * radius < metres) ?? []);
  };

  const crowned = (tree: Hopeful, trunks: readonly Hopeful[]): readonly number[] | undefined => {
    if (tree.kind !== 'oldTree') return undefined;
    const others = trunks.filter(({ kind, spot, room: { from, to } }) => (kind === 'oldTree' || kind === 'golden') && from < tree.room.to && tree.room.from < to && apartBy(spot, tree.spot) < 4 * OLD_TREE.crown);
    return crownAmong(tree.spot, tree.up, OLD_TREE.crown * tree.wide, others.map(({ spot, wide }) => ({ spot, reach: OLD_TREE.crown * wide }))).map((metres) => metres / tree.wide);
  };

  const growPatiently = (plot: number, storey: Storey): Patient<WoodPlot> => remembered(known[storey].plots, plot, function* () {
    const kept = storey === 'standing' ? yield* standingIn(plot) : yield* lowIn(plot);
    const trunks = storey === 'standing' ? yield* gathered(around(plot), standingIn) : [];
    const plants = yield* mappedPatiently(kept, (one): WoodPlant => {
      const crown = crowned(one, trunks);
      return { wood: one.wood, kind: one.kind, size: one.size, wide: one.wide, full: one.full, up: one.up, foot: scale(one.up, surfaceRadius(planet, one.up)), own: one.own, ...(crown ? { crown } : {}) };
    }, WOODS.stride);
    const heights = plants.map(({ foot }) => dot(foot, middleOf(plot)));
    const [bottom, top] = plants.length > 0 ? [Math.min(...heights), Math.max(...heights)] : [radius, radius];
    return { middle: scale(middleOf(plot), (bottom + top) / 2), reach: WOODS.plotMetres + (top - bottom) / 2, plants };
  });

  const stemOf = ({ wood, kind, wide }: WoodPlant): number => biomes[wood]!.elements[kind]!.room.stem * wide;

  const trunksNear = (position: Vec3, metres: number): readonly { readonly foot: Vec3; readonly radius: number }[] => {
    if (!isAround(position)) return [];
    const up = normalize(position);
    return plotsNear(up, metres).flatMap((plot) => known.standing.plots.get(plot)?.plants.filter((plant) => plant.kind !== FALLEN && stemOf(plant) > 0 && apartBy(plant.up, up) * radius < metres) ?? []).map((plant) => ({ foot: plant.foot, radius: stemOf(plant) }));
  };

  const trunkWithin = (up: Vec3, metres: number): WoodPlant | undefined => {
    if (wooded.length === 0) return undefined;
    for (const plot of around(indexOf(grid.cellOf(up)))) {
      const trunk = known.standing.plots.get(plot)?.plants.find((plant) => plant.kind !== FALLEN && apartBy(plant.up, up) * radius < stemOf(plant) + metres);
      if (trunk) return trunk;
    }
    return undefined;
  };
  const isTree = ({ wood, kind }: WoodPlant): boolean => biomes[wood]!.elements[kind]!.habit === TREE_HABIT;
  const stands = new Map<number, Stand>();
  const standRound = (up: Vec3): Stand => {
    const plot = indexOf(grid.cellOf(up));
    const neighbours = around(plot);
    const grown = neighbours.reduce((count, next) => (known.standing.plots.has(next) ? count + 1 : count), 0);
    const remembered = stands.get(plot);
    if (remembered?.grown === grown) return remembered;
    const plants = neighbours.flatMap((next) => known.standing.plots.get(next)?.plants ?? []);
    const stand = { grown, trees: plants.filter(isTree), stemsAt: stemSquares(plants.filter(({ kind }) => kind !== FALLEN).map((plant) => ({ plant, spot: scale(plant.up, radius), stem: stemOf(plant) }))) };
    if (stands.size >= WOODS.standsKept) stands.delete(stands.keys().next().value!);
    stands.set(plot, stand);
    return stand;
  };
  const treesNear = (position: Vec3): readonly WoodPlant[] => (isAround(position) ? standRound(normalize(position)).trees : NO_TREES);
  const trunkAt = (up: Vec3): WoodPlant | undefined => (wooded.length === 0 ? undefined : standRound(up).stemsAt(scale(up, radius)));

  const topAt = (up: Vec3): number => {
    const post = trunkAt(up);
    if (!post || isTree(post)) return Number.NEGATIVE_INFINITY;
    const { foot, kind, wood, size, wide, own } = post;
    if (!isWoodStone(kind)) return length(foot) + biomes[wood]!.elements[kind]!.room.to * size;
    const away = sub(scale(up, length(foot)), foot);
    const ahead = aheadOf(post);
    return length(foot) + size * woodStone(kind, livedVariant(own)).topOver(dot(away, ahead) / wide, dot(away, cross(post.up, ahead)) / wide);
  };

  const plotsNear = (up: Vec3, metres: number): readonly number[] => {
    const nearest = indexOf(grid.cellOf(up));
    const within = Math.cos((metres + WOODS.plotMetres * 0.75) / radius);
    const seen = new Set([nearest]);
    for (const plot of seen) for (const next of around(plot)) if (dot(middleOf(next), up) > within) seen.add(next);
    return [...seen].map((plot) => ({ plot, facing: dot(middleOf(plot), up) })).sort((one, other) => other.facing - one.facing).map(({ plot }) => plot);
  };

  const isAround = (eye: Vec3): boolean => wooded.length > 0 && Math.hypot(...eye) > radius * WOODS.seenFrom;

  const pending = new Set<string>();
  let isHelped = askBeside !== undefined;
  const askFor = (plot: number, storey: Storey): void => {
    const name = `${storey} ${plot}`;
    if (!askBeside || pending.has(name)) return;
    pending.add(name);
    askBeside({ up: middleOf(plot), storey }).then((grown) => {
      pending.delete(name);
      const { plots } = known[storey];
      if (plots.has(plot)) return;
      plots.set(plot, grown);
      forgetBeyond(plots);
    }, () => {
      pending.clear();
      isHelped = false;
    });
  };
  const isGrown = (up: Vec3, reach: Readonly<Record<Storey, number>>): boolean => (['standing', 'low'] as const).every((storey) => plotsNear(up, reach[storey]).every((plot) => known[storey].plots.has(plot)));
  function* growWithin(up: Vec3, reach: Readonly<Record<Storey, number>>, isWanted: () => boolean): Awaiting<void> {
    for (const storey of ['standing', 'low'] as const) for (const plot of plotsNear(up, reach[storey])) {
      if (!isWanted()) return;
      while (isHelped && pending.size >= WOODS.asksAtOnce && isWanted()) yield WAITS;
      if (known[storey].plots.has(plot)) continue;
      if (isHelped) askFor(plot, storey);
      else {
        yield* growPatiently(plot, storey);
        yield;
      }
    }
  }
  function* growWhole(up: Vec3, reach: Readonly<Record<Storey, number>>): Awaiting<void> {
    if (wooded.length === 0) return;
    const isWanted = (): boolean => true;
    yield* growWithin(up, reach, isWanted);
    while (isHelped && !isGrown(up, reach)) {
      yield WAITS;
      yield* growWithin(up, reach, isWanted);
    }
    yield* growWithin(up, reach, isWanted);
  }

  const growAhead = function* (up: Vec3): Awaiting<void> {
    yield* far.growAround(up, () => wooded.length > 0);
    yield* growWhole(up, WOODS.reach);
  };

  const growNear = (up: Vec3, metres: number): Awaiting<void> => growWhole(up, { low: 0, standing: metres });

  const growReady = (up: Vec3): Awaiting<void> => growWhole(up, WOODS.readyWithin);

  let farCentre: Vec3 | undefined;
  function* growHorizon(up: Vec3, isWanted: () => boolean): Patient<void> {
    if (!isWanted() || (farCentre && apartBy(farCentre, up) * radius <= FAR_WOODS.tendsAfter)) return;
    yield* far.growAround(up, isWanted);
    if (isWanted()) farCentre = up;
  }
  const isReady = (up: Vec3): boolean => wooded.length === 0 || isGrown(up, WOODS.readyWithin);

  interface Round {
    readonly up: Vec3;
    readonly ahead: readonly Vec3[];
  }
  let round: Round | undefined;
  let tended: { readonly up: Vec3; readonly seconds: number } | undefined;
  let behind: Round | undefined;
  const wayAhead = (up: Vec3, seconds: number): readonly Vec3[] => {
    if (!tended || seconds <= tended.seconds) return [];
    const walked = apartBy(tended.up, up) * radius;
    if (walked > WOODS.jumps) return [];
    const heading = normalize(sub(up, tended.up));
    const leads = Math.min(WOODS.reach.standing, (walked / (seconds - tended.seconds)) * WOODS.looksAhead);
    return Array.from({ length: Math.ceil(leads / WOODS.readyWithin.low) }, (_, index) => normalize(add(up, scale(heading, Math.min(leads, (index + 1) * WOODS.readyWithin.low) / radius))));
  };
  function* growRound(begun: Round): Awaiting<void> {
    const isWanted = (): boolean => round === begun;
    yield* growWithin(begun.up, WOODS.besideWithin, isWanted);
    yield* growWithin(begun.up, WOODS.readyWithin, isWanted);
    if (behind === begun) behind = undefined;
    for (const place of begun.ahead) yield* growWithin(place, WOODS.readyWithin, isWanted);
  }
  function* growOutward(begun: Round): Awaiting<void> {
    const { up } = begun;
    const isWanted = (): boolean => round === begun;
    yield* inTurns(growRound(begun), growHorizon(up, isWanted));
    yield* growWithin(up, { ...WOODS.readyWithin, low: WOODS.reach.low }, isWanted);
    yield* growWithin(up, WOODS.reach, isWanted);
    if (isWanted()) round = undefined;
  }
  const growInLulls = function* (up: Vec3): Awaiting<void> {
    while (round && !isReady(up)) yield WAITS;
    yield* growReady(up);
  };
  const begin = (up: Vec3, ahead: readonly Vec3[]): Round => {
    const begun = { up, ahead };
    [round, behind] = [begun, begun];
    return begun;
  };
  const growthWanted = (up: Vec3, seconds = 0): Awaiting<void> | undefined => {
    if (wooded.length === 0 || (tended && apartBy(tended.up, up) * radius < WOODS.tendsAfter)) return undefined;
    const ahead = wayAhead(up, seconds);
    tended = { up, seconds };
    centre = up;
    return growOutward(begin(up, ahead));
  };
  function* growAwaited(begun: Round): Awaiting<void> {
    yield* growReady(begun.up);
    if (round === begun) round = undefined;
    if (behind === begun) behind = undefined;
  }
  const growBefore = (up: Vec3): Awaiting<void> => {
    if (isReady(up)) return growReady(up);
    tended = undefined;
    return growAwaited(begin(up, []));
  };

  return {
    names,
    isAround,
    fallenNear,
    lyingOf,
    lay: (plant, at) => lying.set(plant, at),
    growthWanted,
    isBehind: () => !isHelped && behind !== undefined,
    isReady,
    growBefore,
    growAhead,
    growNear,
    growReady,
    growInLulls,
    plotUnder: (up) => indexOf(grid.cellOf(up)),
    plotsNear,
    growPatiently,
    trailMetres,
    wayMetres,
    thickness,
    far,
    trunkAt,
    trunksNear,
    trunkWithin,
    treesNear,
    topAt,
    plotAt: (plot, storey) => hurried(growPatiently(plot, storey)),
    grownAt: (plot, storey) => known[storey].plots.get(plot),
  };
}
