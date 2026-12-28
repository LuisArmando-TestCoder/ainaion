/** @central Which plants of the woods a lens sees, and how many of its leaves each one shows. Plants of one model that show about as many leaves are drawn together; from `coarseFrom` on such a run has plain leaves and a coarse trunk, and a lens that only casts shade sees every plant that way. Every plant is judged by the ball its own model was measured to fill, with room for its largest leaves and the wind; `CROWNS` only says how large a crown is when its leaves are thinned. The bushes in `FINE` are all small leaves, and thick: they show them as plain ones almost from the start, for a narrow leaf looks the same plain. Trees and stones stand firm when the being passes, and every other plant bends. */
import { modelOf, WOOD_MODELS, type WoodKind, type WoodModel } from '../mesh/woodland/models.ts';
import { sphereTouches, type Plane } from '../math/frustum.ts';
import { add, anyPerpendicular, cross, distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { bendingOf } from '../world/plant-bending.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import type { Lying, WoodPlant, WoodPlot } from '../world/woodland/index.ts';
import { FULL_TURN } from '../world/turns.ts';
import { LEAF_POINTS } from './shaders/leaf-outline.wgsl.ts';
import { CROWN_FLOATS, CROWNLESS, WOOD_INSTANCE_FLOATS, WOOD_PAINT } from './shaders/wood-plants.wgsl.ts';

export const WOOD_SEEN = { wholeWithin: 5.5, thinsBy: 1.8, smallWhole: 2.2, fewest: 0.005, perHalving: 2, steps: 17, coarseFrom: 4, bareFrom: 8, leastDetail: 0.6, closeWithin: 4, sways: 1.12, smallUntil: 120, lowUntil: 46, lowFades: 0.7, fine: { keeps: 0.95, casts: 0.6, coarseFrom: 2 }, needles: 2.4, mirrored: 0.25 } as const;

export interface WoodLens {
  readonly eye: Vec3;
  readonly planes: readonly Plane[];
  readonly detail: number;
  readonly isCasting?: boolean;
  readonly onlyTrees?: boolean;
  readonly isMirrored?: boolean;
}

export type LeafShape = keyof typeof LEAF_POINTS;

export interface WoodRun {
  readonly model: WoodModel;
  readonly first: number;
  readonly count: number;
  readonly leaves: number;
  readonly leafShape: LeafShape;
  readonly solid: { readonly first: number; readonly indices: number };
}

export interface WoodLists {
  readonly sort: (standing: readonly WoodPlot[], low: readonly WoodPlot[], lens: WoodLens, models: readonly WoodModel[]) => readonly WoodRun[];
  readonly plants: () => Float32Array<ArrayBuffer>;
  readonly crowns: () => Float32Array<ArrayBuffer>;
  readonly count: () => number;
}

const CROWNS: Partial<Record<string, number>> = { fallenOak: 5, oldTree: 11, golden: 12, crimsonOak: 9, amberOak: 9, conifer: 8, autumn: 6, stack: 26, bottlebrush: 5.5, threadleaf: 5, goldenCane: 4, dewdrop: 3.4, bougainvillea: 3.4 };

const STRANDS: ReadonlySet<string> = new Set(['threadleaf']);

const FINE: ReadonlySet<string> = new Set(['bottlebrush', 'threadleaf', 'dewdrop', 'bougainvillea']);

const keepsOf = (kind: string, isCasting: boolean): number => {
  if (kind === 'conifer') return WOOD_SEEN.needles;
  return FINE.has(kind) ? WOOD_SEEN.fine[isCasting ? 'casts' : 'keeps'] : 1;
};

const BROAD: ReadonlySet<string> = new Set(['croton', 'jade', 'strap', 'broadleaf', 'trillium', 'redbell']);

export const detailSeen = (detail: number): number => WOOD_SEEN.leastDetail + (1 - WOOD_SEEN.leastDetail) * detail;

export const leavesShown = (metres: number, size: number, detail: number): number => Math.max(WOOD_SEEN.fewest, Math.min(1, ((WOOD_SEEN.wholeWithin * size * detail) / Math.max(metres, 0.1)) ** WOOD_SEEN.thinsBy));

export const reachShown = ({ ball, longestLeaf }: WoodModel, size: number, share: number): number => (ball.reach + longestLeaf * (share ** -WOOD_PAINT.fewerGrow - 1)) * size * WOOD_SEEN.sways;

const widest = ({ size, wide }: WoodPlant): number => Math.max(size, wide);

function solidOf({ firstIndex, indices, coarseIndices, bareIndices }: WoodModel, step: number, isPlain: boolean): WoodRun['solid'] {
  if (step >= WOOD_SEEN.bareFrom) return { first: firstIndex + indices, indices: bareIndices };
  return isPlain || step >= WOOD_SEEN.coarseFrom ? { first: firstIndex + indices, indices: coarseIndices } : { first: firstIndex, indices };
}

const stepOf = (share: number, isClose: boolean): number => (isClose ? 0 : Math.min(WOOD_SEEN.steps - 1, 1 + Math.floor(-Math.log2(share) * WOOD_SEEN.perHalving)));

function leafShapeOf(kind: string, step: number, isPlain: boolean): LeafShape {
  if (isPlain || STRANDS.has(kind) || step >= (FINE.has(kind) ? WOOD_SEEN.fine.coarseFrom : WOOD_SEEN.coarseFrom)) return 'far';
  return step === 0 ? 'close' : 'near';
}

const upright = ({ foot, up, own, crown }: WoodPlant): Pick<Lying, 'middle' | 'along'> => {
  const east = anyPerpendicular(up);
  const turn = crown ? 0 : own * WOOD_MODELS.variants * FULL_TURN;
  return { middle: foot, along: normalize(add(scale(east, Math.cos(turn)), scale(cross(up, east), Math.sin(turn)))) };
};

export function createWoodLists(lyingOf: (plant: WoodPlant) => Lying | undefined = () => undefined): WoodLists {
  let plants = new Float32Array(1024 * WOOD_INSTANCE_FLOATS);
  let crowns = new Float32Array(64 * CROWN_FLOATS);
  let count = 0;
  const measured = new WeakMap<WoodPlot, number>();
  const farthestIn = (plot: WoodPlot, models: readonly WoodModel[]): number => {
    const known = measured.get(plot) ?? plot.plants.reduce((most, plant) => {
      const model = models[modelOf(plant.kind as WoodKind, plant.own)]!;
      return Math.max(most, distanceBetween(plant.foot, plot.middle) + model.ball.height * plant.size + reachShown(model, widest(plant), WOOD_SEEN.fewest));
    }, 0);
    measured.set(plot, known);
    return known;
  };
  const larger = (data: Float32Array<ArrayBuffer>, floats: number): Float32Array<ArrayBuffer> => {
    if (floats <= data.length) return data;
    const grown = new Float32Array(Math.max(floats, data.length * 2));
    grown.set(data);
    return grown;
  };
  return {
    sort: (standing, low, { eye, planes, detail, isCasting = false, onlyTrees = false, isMirrored = false }, models) => {
      const isPlain = isCasting || isMirrored;
      const runs = new Map<number, { readonly plant: WoodPlant; readonly share: number; readonly metres: number }[]>();
      const look = (plots: readonly WoodPlot[], until: number): void => plots.forEach((plot) => {
        const farthest = farthestIn(plot, models);
        if (!sphereTouches(planes, plot.middle, farthest) || !isOverHorizon(eye, plot.middle, farthest)) return;
        plot.plants.forEach((plant) => {
          if (onlyTrees && !CROWNS[plant.kind]) return;
          const metres = distanceBetween(plant.foot, eye);
          if (metres > (CROWNS[plant.kind] ? until : Math.min(until, WOOD_SEEN.smallUntil))) return;
          const whole = CROWNS[plant.kind] ? (Math.sqrt(CROWNS[plant.kind]!) / 1.6) * Math.min(1, plant.size) : WOOD_SEEN.smallWhole;
          const share = plant.full * leavesShown(metres, whole * keepsOf(plant.kind, isCasting), (isCasting ? detail : detailSeen(detail)) * (isMirrored ? WOOD_SEEN.mirrored : 1));
          const which = modelOf(plant.kind as WoodKind, plant.own);
          const model = models[which]!;
          const middle = lyingOf(plant)?.middle ?? plant.foot;
          if (!sphereTouches(planes, add(middle, scale(plant.up, model.ball.height * plant.size)), reachShown(model, widest(plant), share))) return;
          const key = which * WOOD_SEEN.steps + stepOf(share, !isPlain && metres < WOOD_SEEN.closeWithin && BROAD.has(plant.kind));
          const run = runs.get(key);
          if (run) run.push({ plant, share, metres });
          else runs.set(key, [{ plant, share, metres }]);
        });
      });
      look(standing, Number.POSITIVE_INFINITY);
      look(low, WOOD_SEEN.lowUntil);
      let crowned = 0;
      count = 0;
      runs.forEach((seen) => seen.sort((one, other) => one.metres - other.metres));
      return [...runs.entries()].sort(([, [one]], [, [other]]) => one!.metres - other!.metres).map(([key, seen]): WoodRun => {
        const model = models[Math.floor(key / WOOD_SEEN.steps)]!;
        const first = count;
        plants = larger(plants, (count + seen.length) * WOOD_INSTANCE_FLOATS);
        seen.forEach(({ plant, share }) => {
          const { kind, size, wide, full, own, crown } = plant;
          const { middle, along } = lyingOf(plant) ?? upright(plant);
          const { gives, beats, limber, yields } = bendingOf(kind, full, own);
          if (crown) {
            crowns = larger(crowns, (crowned + 1) * CROWN_FLOATS);
            crowns.set(crown, crowned * CROWN_FLOATS);
          }
          plants.set([...middle, size, ...along, own, share, crown ? crowned : CROWNLESS[yields ? 'yields' : 'firm'], model.firstLeaf, Math.max(1, model.leaves), wide / size, gives, beats, limber], count * WOOD_INSTANCE_FLOATS);
          crowned += crown ? 1 : 0;
          count += 1;
        });
        return { model, first, count: seen.length, leaves: Math.ceil(model.leaves * seen.reduce((most, { share }) => Math.max(most, share), 0)), leafShape: leafShapeOf(seen[0]!.plant.kind, key % WOOD_SEEN.steps, isPlain), solid: solidOf(model, key % WOOD_SEEN.steps, isPlain) };
      });
    },
    plants: () => plants,
    crowns: () => crowns,
    count: () => count,
  };
}
