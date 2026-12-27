/** @central The woods of a round planet, sown plot by plot from its recipe's `biomes`. Every plot is worked out from the seed alone, in any order, and still nothing collides, not even across the line between two plots: of two plants that want the same room the one of higher rank keeps it, and a rank belongs to the plant and not to the order of sowing. The recipe's `layers` thin each kind, and a kind that they leave out of a plot is not even proposed there. First comes what stands, the trees, stones and shrubs, and then what grows low between them. An old tree also learns how far its crown may reach on every side, half of the way to each neighbour less a gap. */
import { add, anyPerpendicular, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { hurried, mappedPatiently, type Patient } from '../../math/patience.ts';
import { type Cell, createCellGrid } from '../cell-grid.ts';
import { gradientNoiseDerivative3 } from '../noise.ts';
import { apartIn, type BiomeRules, type ElementRule, type Grown, sowingOrder } from '../placement-rules.ts';
import { apartBy, type PlantRoom, roomBetween, roomReach } from '../plant-spacing.ts';
import { type Planet, seaRadiusOf, surfaceRadius } from '../planet.ts';
import type { PlanetPlan } from '../planet-recipe.ts';
import { diceOf } from '../sanctuary-plan.ts';
import { FULL_TURN } from '../turns.ts';
import { layerAt, shareBeside } from '../vegetation-layers.ts';
import { OLD_TREE } from './biomes.ts';
import { CROWN_ROOM } from './crown-room.ts';
import { frontierAt } from './frontier.ts';
import { GROUND_MAP } from '../ground-map.ts';
import { countryAt, HABITAT, HABITATS, type Sowing, type WoodName } from './habitats.ts';
import { pleases, type Site } from './sowing.ts';

export const WOODS = { plotMetres: 20, trailMetres: 34, trailSalt: 420, trailFlattest: 1e-3, seenFrom: 0.9, stride: 24, tendsAfter: 5, reach: { standing: 150, low: 46 },  slopeProbe: 0.6, tallFrom: 2.4, hardFrom: 0.7, crownGap: 0.34, greenFrom: 0.15, greenTo: 0.7, trunkTop: 9, stoneTop: 0.55, shadeFrom: 1.6, shadeTo: 5, sees: 26, leastShare: 0.004, surveyed: 20, remembers: 500, sizes: [0.3, 0.8, 3, 40], ranks: 64 } as const;

const SURVEY = { toTrail: 0, toTrunk: 1, wet: 2, slope: 3, first: 4 } as const;

export interface WoodPlant extends Grown {
  readonly wood: WoodName;
  readonly up: Vec3;
  readonly foot: Vec3;
  readonly own: number;
  readonly crown?: readonly number[];
}

export type Storey = 'standing' | 'low';

export interface WoodPlot {
  readonly middle: Vec3;
  readonly reach: number;
  readonly plants: readonly WoodPlant[];
}

export interface WoodGrounds {
  readonly isClear: (up: Vec3, metres: number) => boolean;
  readonly pathMetres: (up: Vec3) => number;
}

export interface PlanetWoods {
  readonly isAround: (eye: Vec3) => boolean;
  readonly names: readonly WoodName[];
  readonly plotsNear: (up: Vec3, metres: number) => readonly number[];
  readonly plotAt: (plot: number, storey: Storey) => WoodPlot;
  readonly grownAt: (plot: number, storey: Storey) => WoodPlot | undefined;
  readonly growPatiently: (plot: number, storey: Storey) => Patient<WoodPlot>;
  readonly trailMetres: (up: Vec3) => number;
  readonly growthWanted: (up: Vec3) => Patient<void> | undefined;
  readonly thickness: (up: Vec3) => number;
  readonly trunkAt: (up: Vec3) => WoodPlant | undefined;
  readonly trunkWithin: (up: Vec3, metres: number) => WoodPlant | undefined;
  readonly topAt: (up: Vec3) => number;
}

interface Hopeful {
  readonly wood: WoodName;
  readonly kind: string;
  readonly size: number;
  readonly up: Vec3;
  readonly spot: Vec3;
  readonly room: PlantRoom;
  readonly rule: ElementRule;
  readonly rank: number;
  readonly own: number;
}

interface Part {
  readonly wood: WoodName;
  readonly kind: string;
  readonly rule: ElementRule;
  readonly sown: Sowing;
  readonly rank: number;
  readonly salt: number;
}

const STONES: ReadonlySet<string> = new Set(['stone', 'wetStone', 'boulder']);
const isWoodName = (name: string): name is WoodName => name in HABITAT;
export const hasWoods = (biomes: Readonly<Record<string, BiomeRules>>): boolean => Object.keys(biomes).some(isWoodName);
const sized = ({ stem, spread, from, to }: PlantRoom, size: number): PlantRoom => ({ stem: stem * size, spread: spread * size, from: from * size, to: to * size });

export function trailMetresOf({ seed, recipe: { shape: { radius }, trails, grasslands } }: PlanetPlan): (up: Vec3) => number {
  const across = radius / WOODS.trailMetres;
  return (up) => {
    const walked = trails?.metres.measure(up, seed) ?? -1;
    if (walked >= 0) return walked;
    const [here, ...steep] = gradientNoiseDerivative3(up[0] * across, up[1] * across, up[2] * across, seed + WOODS.trailSalt);
    return Math.abs(here) / Math.max(length(tangentPart(steep, up)) / WOODS.trailMetres, WOODS.trailFlattest) + (grasslands?.measure(up, seed) ?? 0) * GROUND_MAP.reach;
  };
}

function partsOf(biomes: Readonly<Record<string, BiomeRules>>): Readonly<Record<Storey, readonly Part[]>> {
  const all = Object.entries(biomes).flatMap(([wood, rules], turn) => {
    if (!isWoodName(wood)) return [];
    const { sown, fillsGaps } = HABITAT[wood];
    const yieldsTo = fillsGaps ? WOODS.ranks : 0;
    return sowingOrder(rules.elements).flatMap((kind, rank): Part[] => (sown[kind] ? [{ wood, kind, rule: rules.elements[kind]!, sown: sown[kind], rank: yieldsTo + rank, salt: turn * WOODS.ranks + rank }] : []));
  });
  const isHost = ({ wood, kind }: Part): boolean => all.some((other) => other.wood === wood && other.rule.needs?.kind === kind);
  const stands = (part: Part): boolean => part.rule.room.to >= WOODS.tallFrom || part.rule.room.stem >= WOODS.hardFrom || isHost(part);
  return { standing: all.filter(stands), low: all.filter((part) => !stands(part)) };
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
    const keyOf = (x: number, y: number, z: number): number => (Math.floor(x / cell) * 92821 + Math.floor(y / cell)) * 92821 + Math.floor(z / cell);
    alike.forEach((rival) => {
      const key = keyOf(...rival.spot);
      const square = squares.get(key);
      if (square) square.push(rival);
      else squares.set(key, [rival]);
    });
    return { reach, cell, squares, keyOf };
  }).filter(({ squares }) => squares.size > 0);
  return ({ spot: [x, y, z], room }, agrees) => sizes.some(({ reach, cell, squares, keyOf }) => {
    const away = Math.ceil((roomReach(room) + reach) / cell);
    for (let i = -away; i <= away; i++) for (let j = -away; j <= away; j++) for (let k = -away; k <= away; k++) {
      if (squares.get(keyOf(x + i * cell, y + j * cell, z + k * cell))?.some(agrees)) return true;
    }
    return false;
  });
}

export function createWoods(planet: Planet, { isClear, pathMetres }: WoodGrounds): PlanetWoods {
  const { seed, recipe: { shape: { radius }, biomes = {}, layers = {}, woodsOpen, rivers, clearings } } = planet;
  const grid = createCellGrid(Math.max(4, Math.round((radius * Math.PI) / 2 / WOODS.plotMetres)));
  const parts = partsOf(biomes);
  const pairs = Object.values(layers);
  const names = Object.keys(biomes).filter(isWoodName);
  const wooded = names.filter((name) => HABITAT[name].inside);
  const apart = Object.fromEntries(names.map((name) => [name, apartIn(biomes[name]!)])) as Readonly<Record<WoodName, ReturnType<typeof apartIn>>>;
  const seaRadius = seaRadiusOf(planet);
  const toTrail = trailMetresOf(planet);
  const trailMetres = (up: Vec3): number => Math.min(toTrail(up), pathMetres(up));
  const cells = new Map<number, Cell>();
  const shelves = () => ({ hopeful: new Map<number, readonly Hopeful[]>(), plots: new Map<number, WoodPlot>() });
  const known = { standing: shelves(), low: shelves() };
  const settled = new Map<number, readonly Hopeful[]>();

  function* remembered<Value>(shelf: Map<number, Value>, key: number, make: () => Patient<Value>): Patient<Value> {
    const found = shelf.get(key);
    if (found !== undefined) return found;
    const made = yield* make();
    shelf.set(key, made);
    if (shelf.size > WOODS.remembers) shelf.delete(shelf.keys().next().value!);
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
    if (HABITAT[wood].fillsGaps) return { share: 1, size: 1 };
    const country = countryAt(up, radius, seed);
    const at = (name: WoodName) => frontierAt(HABITAT[name].inside!(country), up[0] * radius, up[2] * radius, seed + HABITATS.salts[0], up[1] * radius);
    if (!HABITAT[wood].inside) return { share: wooded.reduce((share, name) => share * at(name).neighbour, 1), size: 1 };
    const { forest, size } = at(wood);
    return { share: forest, size };
  };

  const greenAt = (up: Vec3): number => {
    const { meadow } = planet.biomeAt(scale(up, surfaceRadius(planet, up)), up);
    return (1 - (clearings?.measure(up, seed) ?? 0)) * smoothstep(WOODS.greenFrom, WOODS.greenTo, meadow) * (woodsOpen?.measure(up, seed) ?? 1) * (rivers?.dry.measure(up, seed) ?? 1);
  };

  const thickness = (up: Vec3): number => (wooded.length === 0 ? 0 : wooded.reduce((most, wood) => Math.max(most, shareOf(wood, up).share), 0) * greenAt(up));

  function* surveyed(plot: number, present: readonly WoodName[], trunks: readonly Hopeful[]) {
    const cell = cells.get(plot)!;
    const side = WOODS.surveyed + 1;
    const spots = yield* mappedPatiently(Array.from({ length: side * side }, (_, index) => index), (index) => {
      const up = grid.pointIn(cell, (index % side) / WOODS.surveyed, Math.floor(index / side) / WOODS.surveyed);
      const east = anyPerpendicular(up);
      const height = surfaceRadius(planet, up);
      const beside = (way: Vec3): number => (surfaceRadius(planet, normalize(add(up, scale(way, WOODS.slopeProbe / radius)))) - height) / WOODS.slopeProbe;
      const spot = scale(up, radius);
      const toTrunk = trunks.reduce<number>((least, trunk) => Math.min(least, apartBy(spot, trunk.spot) - trunk.room.stem), WOODS.sees);
      const green = greenAt(up);
      const shares = present.map((wood) => shareOf(wood, up)).map(({ share, size }) => ({ share: share * green, size }));
      return [trailMetres(up), toTrunk, height < seaRadius ? 1 : 1 - smoothstep(0, HABITATS.shoreMetres, height - seaRadius), Math.hypot(beside(east), beside(cross(up, east))), ...shares.flatMap(({ share, size }) => [share, size]), ...pairs.map((pair) => layerAt(pair, up, radius, seed))];
    }, WOODS.stride);
    const read = (field: number, aside: number, down: number): number => {
      const [x, y] = [aside * WOODS.surveyed, down * WOODS.surveyed];
      const [column, row] = [Math.min(WOODS.surveyed - 1, Math.floor(x)), Math.min(WOODS.surveyed - 1, Math.floor(y))];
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
      shareAt: (wood: WoodName, aside: number, down: number): number => read(SURVEY.first + 2 * present.indexOf(wood), aside, down),
      youngAt: (wood: WoodName, aside: number, down: number): number => read(SURVEY.first + 2 * present.indexOf(wood) + 1, aside, down),
      siteAt: ([x, y, z]: Vec3, aside: number, down: number): Site => {
        const toTrunk = read(SURVEY.toTrunk, aside, down);
        return { x, y, z, toTrail: read(SURVEY.toTrail, aside, down), toTrunk, light: smoothstep(WOODS.shadeFrom, WOODS.shadeTo, toTrunk), wet: read(SURVEY.wet, aside, down), slope: read(SURVEY.slope, aside, down) };
      },
    };
  }

  const hopefulIn = (plot: number, storey: Storey): Patient<readonly Hopeful[]> => remembered(known[storey].hopeful, plot, function* () {
    const cell = cells.get(plot)!;
    const reachesHere = (wood: WoodName): boolean => [[0.5, 0.5], [0, 0], [0, 1], [1, 0], [1, 1]].some(([aside, down]) => shareOf(wood, grid.pointIn(cell, aside!, down!)).share > WOODS.leastShare);
    const present = names.filter(reachesHere);
    const { mostOf, pairedAt, shareAt, youngAt, siteAt } = yield* surveyed(plot, present, storey === 'low' ? yield* gathered(around(plot), standingIn) : []);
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
        const size = (least + (most - least) * grows * (0.6 + 0.4 * pleased)) * youngAt(wood, aside, down);
        const room = sized(rule.room, size);
        return isClear(up, room.stem) ? [{ wood, kind, size, up, spot: scale(up, radius), room, rule, rank: rank + own, own }] : [];
      });
    }, 1);
    return sownParts.flat();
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

  function* lowIn(plot: number): Patient<readonly Hopeful[]> {
    const meets = meetingsWith(yield* gathered(around(plot), standingIn), gap);
    const hasHost = (one: Hopeful): boolean => !one.rule.needs || meets(one, ({ wood, kind, spot }) => wood === one.wood && kind === one.rule.needs!.kind && apartBy(spot, one.spot) <= one.rule.needs!.within);
    const rivals = yield* gathered(around(plot), (near) => hopefulIn(near, 'low'));
    return yield* sifted(yield* keptAmong(yield* hopefulIn(plot, 'low'), rivals, 0), (one) => !meets(one, (other) => !isApart(one, other)) && hasHost(one));
  }

  const crowned = (tree: Hopeful, trunks: readonly Hopeful[]): readonly number[] | undefined => {
    if (tree.kind !== 'oldTree') return undefined;
    const others = trunks.filter(({ kind, spot }) => (kind === 'oldTree' || kind === 'golden') && apartBy(spot, tree.spot) < 4 * OLD_TREE.crown);
    return crownAmong(tree.spot, tree.up, OLD_TREE.crown * tree.size, others.map(({ spot, size }) => ({ spot, reach: OLD_TREE.crown * size }))).map((metres) => metres / tree.size);
  };

  const growPatiently = (plot: number, storey: Storey): Patient<WoodPlot> => remembered(known[storey].plots, plot, function* () {
    const kept = storey === 'standing' ? yield* standingIn(plot) : yield* lowIn(plot);
    const trunks = storey === 'standing' ? yield* gathered(around(plot), standingIn) : [];
    const plants = yield* mappedPatiently(kept, (one): WoodPlant => {
      const crown = crowned(one, trunks);
      return { wood: one.wood, kind: one.kind, size: one.size, up: one.up, foot: scale(one.up, surfaceRadius(planet, one.up)), own: one.own, ...(crown ? { crown } : {}) };
    }, WOODS.stride);
    const heights = plants.map(({ foot }) => dot(foot, middleOf(plot)));
    const [bottom, top] = plants.length > 0 ? [Math.min(...heights), Math.max(...heights)] : [radius, radius];
    return { middle: scale(middleOf(plot), (bottom + top) / 2), reach: WOODS.plotMetres + (top - bottom) / 2, plants };
  });

  const trunkWithin = (up: Vec3, metres: number): WoodPlant | undefined => {
    if (wooded.length === 0) return undefined;
    for (const plot of around(indexOf(grid.cellOf(up)))) {
      const trunk = known.standing.plots.get(plot)?.plants.find((plant) => apartBy(plant.up, up) * radius < biomes[plant.wood]!.elements[plant.kind]!.room.stem * plant.size + metres);
      if (trunk) return trunk;
    }
    return undefined;
  };
  const trunkAt = (up: Vec3): WoodPlant | undefined => trunkWithin(up, 0);

  const plotsNear = (up: Vec3, metres: number): readonly number[] => {
    const nearest = indexOf(grid.cellOf(up));
    const within = Math.cos((metres + WOODS.plotMetres * 0.75) / radius);
    const seen = new Set([nearest]);
    for (const plot of seen) for (const next of around(plot)) if (dot(middleOf(next), up) > within) seen.add(next);
    return [...seen].map((plot) => ({ plot, facing: dot(middleOf(plot), up) })).sort((one, other) => other.facing - one.facing).map(({ plot }) => plot);
  };

  let centre: Vec3 | undefined;
  function* growAround(up: Vec3): Patient<void> {
    for (const storey of ['low', 'standing'] as const) for (const plot of plotsNear(up, WOODS.reach[storey])) {
      if (centre && centre !== up) return;
      if (known[storey].plots.has(plot)) continue;
      yield* growPatiently(plot, storey);
      yield;
    }
  }

  const growthWanted = (up: Vec3): Patient<void> | undefined => {
    if (wooded.length === 0 || (centre && apartBy(centre, up) * radius < WOODS.tendsAfter)) return undefined;
    centre = up;
    return growAround(up);
  };

  return {
    names,
    isAround: (eye) => wooded.length > 0 && Math.hypot(...eye) > radius * WOODS.seenFrom,
    growthWanted,
    plotsNear,
    growPatiently,
    trailMetres,
    thickness,
    trunkAt,
    trunkWithin,
    topAt: (up) => {
      const trunk = trunkAt(up);
      return trunk ? Math.hypot(...trunk.foot) + (STONES.has(trunk.kind) ? WOODS.stoneTop * trunk.size : WOODS.trunkTop) : Number.NEGATIVE_INFINITY;
    },
    plotAt: (plot, storey) => hurried(growPatiently(plot, storey)),
    grownAt: (plot, storey) => known[storey].plots.get(plot),
  };
}
