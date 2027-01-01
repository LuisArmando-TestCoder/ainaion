/** @central Where the meadow trees stand. The planet is laid out in cells of one tree each, grouped into plots. A plot is planted from the world seed the first time anyone asks about it, or by plantFrom, which fills the near ground at once and then one more row of cells at each call, so that no single step pays for a plot, always with the same trees. The rows go to whatever is nearest to the being or to the far side of an open portal, so the land seen through a portal has its trees before anyone crosses. Trees that grow on rock (hanging-wood.ts) are handed in whole. A tree that would leave the being no room to walk past its neighbour is not planted. No tree stands where its crown would reach into a built way (walkways.ts). What the land says at its foot, with the shade of its grove, chooses the life a tree has had (tree-lives.ts), its size and how wide it stands. A tree keeps to the inner part of its cell, so whoever wants to know what stands at a point looks at one cell only. FOREST holds the density, KINDS what each kind of tree needs, and BANDS how finely it is drawn from how far; a plot of small trees that `looksFarther` is drawn as coarsely as large trees that much farther off. */
import { hurried, type Patient } from '../math/patience.ts';
import { anyPerpendicular, add, cross, distanceBetween, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { handedDown, heardFrom, type Hears, type Place } from '../mappings/places/index.ts';
import { biomeAt, type Biome } from './biome.ts';
import { type Cell, createCellGrid } from './cell-grid.ts';
import { FACES, faceSpotOf, type FaceSpot } from './cube-sphere.ts';
import { gardenSites, GARDENS } from './garden-sites.ts';
import { gateOf } from './garden.ts';
import { clearingsOf } from './sanctuary-ground.ts';
import { groundFacing } from './ground-kind.ts';
import { landPlaceOf } from './land-place.ts';
import { lifeAt, TREE_LIVES } from './tree-lives.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';
import { apartIn, type BiomeRules } from './placement-rules.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import type { Slope } from './rooted.ts';
import { slopeRound } from './tree-ground.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';
import { FULL_TURN } from './turns.ts';
import type { EntersWay } from './walkways.ts';

export const FOREST = {
  plotsPerSide: 26,
  cellsPerPlot: 6,
  atOnceMetres: 40,
  onArrivalMetres: 120,
  glanceMetres: 6,
  greenAtGlance: 0.3,
  strays: 0.25,
  groveMetres: 78,
  gladeBelow: -0.36,
  denseAbove: -0.12,
  sparsest: 0.03,
  densest: 0.95,
  greenest: 0.6,
  aboveSea: 0.9,
  mossMetres: 52,
  mossMatters: 0.24,
  smallest: 0.74,
  largest: 1.2,
  widens: 0.16,
  pathMargin: 2.5,
  passes: 0.5,
  trunkTop: 7,
  variants: TREE_LIVES.length,
  crowds: 1.3,
  thrives: { size: { aged: 0.35, rich: 0.15, cold: -0.2 }, wide: { shaded: -0.5, aged: 0.2 } },
  stepsAside: 0.6,
  remembersWithin: 3,
  mossyWoodLeaners: 14,
} as const;

export const KINDS = {
  leaner: { collar: 0.62, tall: 9.5, reach: 7.5, share: 1.1, likesMoss: 0.85 },
  crown: { collar: 0.5, tall: 8.5, reach: 6, share: 1.3, likesMoss: 0.3 },
  umbrella: { collar: 0.42, tall: 9.6, reach: 6.8, share: 0.7, likesMoss: 0.15 },
  weeper: { collar: 0.4, tall: 9, reach: 5.6, share: 0.55, likesMoss: 0.65 },
  sapling: { collar: 0.16, tall: 5.4, reach: 2.6, share: 0.55, likesMoss: 0.5 },
} as const;

export type TreeKind = keyof typeof KINDS;
export const TREE_KINDS = Object.keys(KINDS) as readonly TreeKind[];

export const BANDS = {
  close: { from: 0, until: 7 },
  near: { from: 7, until: 17 },
  middle: { from: 17, until: 50 },
  far: { from: 50, until: 125 },
  speck: { from: 125, until: 1200 },
} as const;

export const BAND_CROSSING = 0.16;

export const MEADOW_WOOD: BiomeRules = {
  borders: [],
  elements: Object.fromEntries(TREE_KINDS.map((kind) => [kind, {
    room: { stem: KINDS[kind].collar, spread: KINDS[kind].collar, from: 0, to: KINDS[kind].tall },
    suits: [({ wet }) => wet === 0],
    keepsFrom: Object.fromEntries(TREE_KINDS.map((other) => [other, FOREST.passes])),
  }])),
};

export type Band = keyof typeof BANDS;
export const BAND_NAMES = Object.keys(BANDS) as readonly Band[];

export interface PlantedTree {
  readonly kind: TreeKind;
  readonly variant: number;
  readonly foot: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly size: number;
  readonly wide: number;
  readonly own: number;
  readonly lies: Slope;
}

export interface Plot {
  readonly middle: Vec3;
  readonly centre: Vec3;
  readonly top: number;
  readonly reach: number;
  readonly trees: readonly PlantedTree[];
  readonly looksFarther?: number;
}

export type Clearance = (direction: Vec3, metres: number) => boolean;

export interface Forest {
  readonly plots: () => readonly Plot[];
  readonly plotsFrom: (direction: Vec3) => Iterable<Plot>;
  readonly plantFrom: (direction: Vec3, atOnceMetres?: number, alsoAround?: readonly Vec3[]) => boolean;
  readonly plantAround: (direction: Vec3, metres: number) => Patient<void>;
  readonly treeAt: (direction: Vec3, spot?: FaceSpot) => PlantedTree | undefined;
  readonly near: (at: Vec3) => readonly PlantedTree[];
  readonly grownAt: (direction: Vec3) => PlantedTree | undefined;
}

const SIDE = FOREST.plotsPerSide * FOREST.cellsPerPlot;
const PLOTS_PER_FACE = FOREST.plotsPerSide ** 2;
const PLOT_COUNT = FACES.length * PLOTS_PER_FACE;
const SALT = { grove: 190, moss: 191, place: 192, chance: 193, shape: 194, turn: 195, life: 196 } as const;
const NOTHING = -1;

const unitOf = (hash: number): number => (hash >>> 8) / 0x1000000;
const metresBetween = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;

export const cellMetres = (Math.PI / 2 / SIDE) * PLANET.radius;

export function groveAt(direction: Vec3, seed: number): number {
  const across = PLANET.radius / FOREST.groveMetres;
  const thick = gradientNoise3(direction[0] * across, direction[1] * across, direction[2] * across, seed + SALT.grove);
  return FOREST.sparsest + (FOREST.densest - FOREST.sparsest) * smoothstep(FOREST.gladeBelow, FOREST.denseAbove, thick);
}

function mossinessAt(direction: Vec3, seed: number): number {
  const across = PLANET.radius / FOREST.mossMetres;
  return 0.5 + gradientNoise3(direction[0] * across, direction[1] * across, direction[2] * across, seed + SALT.moss);
}

export function kindFor(mossiness: number, roll: number): TreeKind {
  const weights = TREE_KINDS.map((kind) => KINDS[kind].share * Math.exp(-(((mossiness - KINDS[kind].likesMoss) / FOREST.mossMatters) ** 2) / 2));
  let left = roll * weights.reduce((sum, weight) => sum + weight, 0);
  return TREE_KINDS[weights.findIndex((weight) => (left -= weight) <= 0)] ?? 'crown';
}

const heardShare = (share: number, hears: Hears, place: Place): number => Math.min(1, Math.max(0, share + heardFrom(hears, place) - 1));

const suitsTrees = ({ meadow }: Biome): boolean => meadow >= FOREST.greenest;

const { pointIn: cellPoint, cellAt } = createCellGrid(SIDE);

function treeInCell(planet: Planet, isClear: Clearance, entersWay: EntersWay, cell: Cell): PlantedTree | undefined {
  const { seed } = planet;
  const roll = (salt: number, turn: number): number => unitOf(hash3(cell.column, cell.row, cell.face * 8 + turn, seed + salt));
  const stray = (turn: number): number => 0.5 + (roll(SALT.place, turn) * 2 - 1) * FOREST.strays;
  const up = cellPoint(cell, stray(0), stray(1));
  const grove = groveAt(up, seed);
  if (roll(SALT.chance, 0) > grove) return undefined;
  if (biomeAt(scale(up, PLANET.radius + FOREST.glanceMetres), up, seed).meadow < FOREST.greenAtGlance) return undefined;
  const radius = surfaceRadius(planet, up);
  if (radius < PLANET.radius + TERRAIN.seaLevel + FOREST.aboveSea) return undefined;
  const kind = kindFor(mossinessAt(up, seed), roll(SALT.shape, 0));
  if (!isClear(up, KINDS[kind].collar + FOREST.pathMargin)) return undefined;
  const facing = groundFacing(planet, up);
  const foot = scale(up, radius);
  const biome = planet.biomeAt(foot, facing);
  if (!suitsTrees(biome)) return undefined;
  const place = handedDown(landPlaceOf(planet, foot, facing, biome), { shaded: FOREST.crowds * (grove - 0.5) });
  const east = anyPerpendicular(up);
  const turn = roll(SALT.turn, 0) * FULL_TURN;
  const north = cross(up, east);
  const ahead = normalize([0, 1, 2].map((axis) => east[axis]! * Math.cos(turn) + north[axis]! * Math.sin(turn)) as unknown as Vec3);
  const aside = cross(up, ahead);
  const tree = {
    kind,
    variant: lifeAt(place, (life) => roll(SALT.life, life)),
    foot,
    up,
    ahead,
    size: FOREST.smallest + (FOREST.largest - FOREST.smallest) * heardShare(roll(SALT.shape, 2), FOREST.thrives.size, place),
    wide: 1 + FOREST.widens * (heardShare(roll(SALT.shape, 3), FOREST.thrives.wide, place) * 2 - 1),
    own: roll(SALT.turn, 1),
  };
  const planted: PlantedTree = { ...tree, lies: [0, 0] };
  if (entersWay(planted)) return undefined;
  return { ...planted, lies: slopeRound((over, beside) => surfaceRadius(planet, normalize(add(tree.foot, add(scale(ahead, over), scale(aside, beside)))))) };
}

const collarOf = ({ kind, size }: PlantedTree): number => KINDS[kind].collar * size;
const metresApart = apartIn(MEADOW_WOOD);
const sizeOf = ({ kind, size }: PlantedTree): Pick<PlantedTree, 'kind' | 'size'> => ({ kind, size });
const crowd = (tree: PlantedTree, other: PlantedTree): boolean => distanceBetween(tree.foot, other.foot) <= metresApart(sizeOf(tree), sizeOf(other));

export function clearOfGrounds(planet: Planet, glades: readonly { readonly up: Vec3; readonly metres: number }[] = []): Clearance {
  const kept = [...gardenSites(planet.seed).flatMap((site) => [{ up: normalize(site.centre), metres: GARDENS.radius }, { up: gateOf(site).at, metres: GARDENS.gateGladeMetres }]), ...clearingsOf(planet.seed).map(({ up, radius }) => ({ up, metres: radius })), ...glades];
  return (direction, metres) => kept.every((ground) => metresBetween(ground.up, direction) > ground.metres + metres);
}

const plotOf = ({ face, column, row }: Cell): number => face * PLOTS_PER_FACE + Math.floor(row / FOREST.cellsPerPlot) * FOREST.plotsPerSide + Math.floor(column / FOREST.cellsPerPlot);
const cellInPlot = ({ column, row }: Cell): number => (row % FOREST.cellsPerPlot) * FOREST.cellsPerPlot + (column % FOREST.cellsPerPlot);

function firstCellOf(plot: number): Cell {
  const inFace = plot % PLOTS_PER_FACE;
  return { face: Math.floor(plot / PLOTS_PER_FACE), column: (inFace % FOREST.plotsPerSide) * FOREST.cellsPerPlot, row: Math.floor(inFace / FOREST.plotsPerSide) * FOREST.cellsPerPlot };
}

const middleOf = (plot: number): Vec3 => {
  const { face, column, row } = firstCellOf(plot);
  return cellPoint({ face, column, row }, FOREST.cellsPerPlot / 2, FOREST.cellsPerPlot / 2);
};

interface Bed {
  readonly plot: number;
  row: number;
  readonly slots: Int16Array;
  readonly trees: PlantedTree[];
}

export function treetopOf({ kind, foot, size }: PlantedTree): number {
  return length(foot) + KINDS[kind].tall * size;
}

export function createForest(planet: Planet, isClear: Clearance = clearOfGrounds(planet), hanging: readonly Plot[] = [], entersWay: EntersWay = () => false): Forest {
  const middles = Array.from({ length: PLOT_COUNT }, (_, plot) => middleOf(plot));
  const halfPlot = (cellMetres * FOREST.cellsPerPlot) / Math.SQRT2;
  const cells: (Int16Array | undefined)[] = new Array(PLOT_COUNT);
  const planted: (Plot | undefined)[] = new Array(PLOT_COUNT);
  let standing: readonly Plot[] = hanging;
  const unplanted = new Set(middles.keys());
  const bedOf = (plot: number): Bed => ({ plot, row: 0, slots: new Int16Array(FOREST.cellsPerPlot ** 2).fill(NOTHING), trees: [] });
  const plantRow = (bed: Bed): boolean => {
    const first = firstCellOf(bed.plot);
    for (let column = 0; column < FOREST.cellsPerPlot; column++) {
      const cell = { face: first.face, column: first.column + column, row: first.row + bed.row };
      const tree = treeInCell(planet, isClear, entersWay, cell);
      if (!tree || bed.trees.some((other) => crowd(tree, other))) continue;
      bed.slots[cellInPlot(cell)] = bed.trees.length;
      bed.trees.push(tree);
    }
    bed.row += 1;
    return bed.row < FOREST.cellsPerPlot;
  };
  const finish = ({ plot, slots, trees }: Bed): Plot => {
    const known = planted[plot];
    if (known) return known;
    const heights = trees.map((tree) => length(tree.foot));
    const [bottom, top] = [Math.min(...heights), Math.max(...heights)];
    const fresh: Plot = { middle: middles[plot]!, centre: scale(middles[plot]!, trees.length > 0 ? (bottom + top) / 2 : PLANET.radius), top, reach: (top - bottom || 0) / 2 + halfPlot + KINDS.leaner.reach * FOREST.largest, trees };
    [cells[plot], planted[plot]] = [slots, fresh];
    unplanted.delete(plot);
    if (trees.length > 0) standing = [...standing, fresh];
    return fresh;
  };
  const plantPatiently = function* (plot: number): Patient<Plot> {
    const known = planted[plot];
    if (known) return known;
    const bed = bedOf(plot);
    while (plantRow(bed)) yield;
    return finish(bed);
  };
  const plant = (plot: number): Plot => hurried(plantPatiently(plot));
  let growing: Bed | undefined;
  let nearby: { readonly middle: Vec3; readonly among: readonly Plot[]; readonly trees: readonly PlantedTree[] } | undefined;
  return {
    plots: () => standing,
    plotsFrom: function* (direction) {
      const facing = middles.map((middle) => dot(middle, direction));
      for (const plot of [...middles.keys()].sort((one, other) => facing[other]! - facing[one]!)) yield plant(plot);
    },
    plantAround: function* (direction, metres) {
      const closest = Math.cos((metres + halfPlot) / PLANET.radius);
      for (const plot of [...unplanted]) if (dot(middles[plot]!, direction) > closest) yield* plantPatiently(plot);
    },
    plantFrom: (direction, atOnceMetres = FOREST.atOnceMetres, alsoAround = []) => {
      const soon = Math.cos((atOnceMetres + halfPlot) / PLANET.radius);
      let [nearest, closest] = [NOTHING, -1];
      for (const plot of unplanted) {
        const middle = middles[plot]!;
        if (dot(middle, direction) > soon) {
          plant(plot);
          continue;
        }
        const facing = [direction, ...alsoAround].reduce((most, place) => Math.max(most, dot(middle, place)), -1);
        if (facing > closest) [nearest, closest] = [plot, facing];
      }
      if (nearest !== NOTHING) growing ??= bedOf(nearest);
      if (growing && !plantRow(growing)) {
        finish(growing);
        growing = undefined;
      }
      return unplanted.size > 0;
    },
    near: (at) => {
      if (nearby?.among !== standing || distanceBetween(nearby.middle, at) > FOREST.remembersWithin) {
        const within = (metres: number, from: Vec3): boolean => distanceBetween(from, at) < metres + FOREST.remembersWithin;
        nearby = { middle: at, among: standing, trees: standing.filter(({ centre, reach }) => within(reach, centre)).flatMap(({ trees }) => trees.filter(({ foot, kind, size }) => within(Math.max(KINDS[kind].reach, KINDS[kind].tall) * size, foot))) };
      }
      return nearby.trees;
    },
    grownAt: (direction) => {
      const cell = cellAt(faceSpotOf(direction));
      const plot = plotOf(cell);
      return planted[plot]?.trees[cells[plot]![cellInPlot(cell)]!];
    },
    treeAt: (direction, spot = faceSpotOf(direction)) => {
      const cell = cellAt(spot);
      const plot = plotOf(cell);
      const { trees } = plant(plot);
      return trees[cells[plot]![cellInPlot(cell)]!];
    },
  };
}

export function isOnTrunk(forest: Pick<Forest, 'treeAt'>, direction: Vec3, spot?: FaceSpot): boolean {
  const tree = forest.treeAt(direction, spot);
  return tree !== undefined && metresBetween(tree.up, direction) < collarOf(tree);
}

export function radiusOnTrunk(forest: Pick<Forest, 'treeAt'>, direction: Vec3, groundRadius: number, spot?: FaceSpot): number {
  return isOnTrunk(forest, direction, spot) ? groundRadius + FOREST.trunkTop : groundRadius;
}

export function clearOfTrunk(forest: Pick<Forest, 'treeAt'>, direction: Vec3): Vec3 {
  const tree = forest.treeAt(direction);
  if (!tree) return direction;
  const reach = collarOf(tree) + FOREST.stepsAside;
  if (metresBetween(tree.up, direction) >= reach) return direction;
  return normalize(add(tree.foot, scale(tree.ahead, reach)));
}

export function* mossyWoodPatiently(forest: Pick<Forest, 'plotsFrom' | 'treeAt'>, direction: Vec3): Patient<Vec3 | undefined> {
  let [thickest, middle]: [number, Vec3 | undefined] = [0, undefined];
  for (const plot of forest.plotsFrom(direction)) {
    const leaners = plot.trees.filter(({ kind }) => kind === 'leaner').length;
    if (leaners > thickest) [thickest, middle] = [leaners, plot.middle];
    if (thickest >= FOREST.mossyWoodLeaners) break;
    yield;
  }
  return middle && clearOfTrunk(forest, middle);
}

export function nearestMossyWood(forest: Pick<Forest, 'plotsFrom' | 'treeAt'>, direction: Vec3): Vec3 | undefined {
  return hurried(mossyWoodPatiently(forest, direction));
}

const isLeaving = (band: Band, metres: number): boolean => metres * metres > BANDS[band].from * BANDS[band].until;

export const standsOfBand = (band: Band, metres: number): number => (isLeaving(band, metres) ? smoothstep(0.5, 1, bandShare(band, metres)) : 1);

const SHOWN = { steps: 255, room: 2 } as const;

export const packedShown = ({ share, stands }: { readonly share: number; readonly stands: number }): number => Math.round(stands * SHOWN.steps) + share / SHOWN.room;

export const SHOWN_WGSL = `
fn shareIn(shown: f32) -> f32 {
  return fract(shown) * ${SHOWN.room.toFixed(1)};
}

fn standsIn(shown: f32) -> f32 {
  return floor(shown) / ${SHOWN.steps.toFixed(1)};
}
`;

export function bandShare(band: Band, metres: number): number {
  const { from, until } = BANDS[band];
  const comes = from === 0 ? 1 : smoothstep(from * (1 - BAND_CROSSING), from * (1 + BAND_CROSSING), metres);
  return comes * (1 - smoothstep(until * (1 - BAND_CROSSING), until * (1 + BAND_CROSSING), metres));
}
