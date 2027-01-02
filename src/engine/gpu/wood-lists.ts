/** @central Which plants of the woods a lens sees, and how many of its leaves each one shows. Plants of one model that show about as many leaves are drawn together; from `coarseFrom` on such a run has plain leaves and a coarse trunk, and a lens that only casts shade sees every plant that way. Every plant is judged by the ball its own model was measured to fill, with room for its largest leaves and the wind; `CROWNS` only says how large a crown is when its leaves are thinned. The bushes in `FINE` are all small leaves, and thick: they show them as plain ones almost from the start, for a narrow leaf looks the same plain. Trees and stones stand firm when the being passes, and every other plant bends. */
import { modelOf, type WoodKind, type WoodModel } from '../mesh/woodland/models.ts';
import { type BallShelf, shelveBalls } from '../math/ball-shelf.ts';
import { sphereTouches, type Plane } from '../math/frustum.ts';
import { add, distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { softerBy, stemOf, yieldsToBeing } from '../world/plant-bending.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import { aheadOf, type Lying, type WoodPlant, type WoodPlot } from '../world/woodland/index.ts';
import { LEAF_POINTS } from './shaders/leaf-outline.wgsl.ts';
import { CROWN_FLOATS, CROWNLESS, WOOD_INSTANCE_FLOATS, WOOD_PAINT, WOOD_STEPS } from './shaders/wood-plants.wgsl.ts';

export const WOOD_SEEN = { wholeWithin: 5.5, thinsBy: 1.8, smallWhole: 2.2, fewest: 0.005, perHalving: WOOD_STEPS.perHalving, steps: 17, coarseFrom: WOOD_STEPS.coarseFrom, bareFrom: 8, leastDetail: 0.6, closeWithin: 4, sways: 1.12, smallUntil: 120, lowUntil: 46, lowFades: 0.7, fine: { keeps: 0.95, casts: 0.6, coarseFrom: 2 }, needles: 2.4, mirrored: 0.25 } as const;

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
  readonly stillLies: () => boolean;
}

export type LaidPlots = (plot: WoodPlot, models: readonly WoodModel[]) => LaidPlot;

const CROWNS: Partial<Record<string, number>> = { fallenOak: 5, oldTree: 11, golden: 12, crimsonOak: 9, amberOak: 9, conifer: 8, autumn: 6, stack: 26, bottlebrush: 5.5, threadleaf: 5, dewdrop: 3.4, bougainvillea: 3.4 };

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

const upright = (plant: WoodPlant): Pick<Lying, 'middle' | 'along'> => ({ middle: plant.foot, along: aheadOf(plant) });

interface LaidPlant {
  readonly plant: WoodPlant;
  readonly lying: Lying | undefined;
  readonly model: WoodModel;
  readonly which: number;
  readonly isTall: boolean;
  readonly isBroad: boolean;
  readonly seenWhole: number;
  readonly castWhole: number;
  readonly crownMiddle: Vec3;
  readonly bare: number;
  readonly row: Float32Array;
}

interface LaidPlot {
  readonly farthest: number;
  readonly standing: BallShelf<LaidPlant>;
  readonly lying: LaidPlant[];
}

interface SeenPlant {
  readonly laid: LaidPlant;
  readonly share: number;
  readonly metres: number;
}

const ROW = { share: 8, crown: 9 } as const;

const widestSeen = ({ model, plant, bare }: Pick<LaidPlant, 'model' | 'plant' | 'bare'>): number => Math.max(bare, reachShown(model, widest(plant), WOOD_SEEN.fewest * plant.full));

function laidPlant(plant: WoodPlant, models: readonly WoodModel[], lying: Lying | undefined): LaidPlant {
  const { kind, up, size, wide, full, own, crown } = plant;
  const which = modelOf(kind as WoodKind, own);
  const model = models[which]!;
  const { middle, along } = lying ?? upright(plant);
  const crownWide = CROWNS[kind];
  const whole = crownWide ? (Math.sqrt(crownWide) / 1.6) * Math.min(1, size) : WOOD_SEEN.smallWhole;
  return {
    plant, lying, model, which,
    isTall: Boolean(crownWide),
    isBroad: BROAD.has(kind),
    seenWhole: whole * keepsOf(kind, false),
    castWhole: whole * keepsOf(kind, true),
    crownMiddle: add(middle, scale(up, model.ball.height * size)),
    bare: reachShown(model, widest(plant), 1),
    row: Float32Array.of(...middle, size, ...along, own, 0, crown ? 0 : CROWNLESS[yieldsToBeing(kind) ? 'yields' : 'firm'], model.firstLeaf, Math.max(1, model.leaves), wide / size, softerBy(full, own), 2 * model.ball.height * size, stemOf(kind)?.limber ?? 1),
  };
}

type LyingOf = (plant: WoodPlant) => Lying | undefined;

const NOTHING_LIES: LyingOf = () => undefined;

export function layPlots(lyingOf: LyingOf = NOTHING_LIES): LaidPlots {
  const known = new WeakMap<WoodPlot, LaidPlot>();
  return (plot, models) => {
    const found = known.get(plot);
    if (found) return found;
    const plants = plot.plants.map((plant) => laidPlant(plant, models, lyingOf(plant)));
    const farthest = plants.reduce((most, { plant, model }) => Math.max(most, distanceBetween(plant.foot, plot.middle) + model.ball.height * plant.size + reachShown(model, widest(plant), WOOD_SEEN.fewest)), 0);
    const standing = shelveBalls(plants.filter(({ lying }) => !lying), (laid) => ({ middle: laid.crownMiddle, radius: widestSeen(laid) }));
    const laid = { farthest, standing, lying: plants.filter(({ lying }) => lying) };
    known.set(plot, laid);
    return laid;
  };
}

export function createWoodLists(lyingOf: LyingOf = NOTHING_LIES, laidOut: LaidPlots = layPlots(lyingOf)): WoodLists {
  let plants = new Float32Array(1024 * WOOD_INSTANCE_FLOATS);
  let crowns = new Float32Array(64 * CROWN_FLOATS);
  let count = 0;
  let lain: readonly LaidPlant[] = [];
  const larger = (data: Float32Array<ArrayBuffer>, floats: number): Float32Array<ArrayBuffer> => {
    if (floats <= data.length) return data;
    const grown = new Float32Array(Math.max(floats, data.length * 2));
    grown.set(data);
    return grown;
  };
  return {
    sort: (standing, low, { eye, planes, detail, isCasting = false, onlyTrees = false, isMirrored = false }, models) => {
      const isPlain = isCasting || isMirrored;
      const runs = new Map<number, SeenPlant[]>();
      const lies: LaidPlant[] = [];
      lain = lies;
      const shownAt = (isCasting ? detail : detailSeen(detail)) * (isMirrored ? WOOD_SEEN.mirrored : 1);
      const isSeen = ({ crownMiddle, bare, model, plant }: LaidPlant, share: number): boolean => sphereTouches(planes, crownMiddle, bare) || sphereTouches(planes, crownMiddle, reachShown(model, widest(plant), share));
      const consider = (laid: LaidPlant, until: number): void => {
        const { plant, isTall, isBroad, which } = laid;
        if (onlyTrees && !isTall) return;
        const metres = distanceBetween(plant.foot, eye);
        if (metres > (isTall ? until : Math.min(until, WOOD_SEEN.smallUntil))) return;
        const share = plant.full * leavesShown(metres, isCasting ? laid.castWhole : laid.seenWhole, shownAt);
        if (!isSeen(laid, share)) return;
        const key = which * WOOD_SEEN.steps + stepOf(share, isBroad && !isPlain && metres < WOOD_SEEN.closeWithin);
        const run = runs.get(key);
        if (run) run.push({ laid, share, metres });
        else runs.set(key, [{ laid, share, metres }]);
      };
      const look = (plots: readonly WoodPlot[], until: number): void => {
        for (const plot of plots) {
          const { farthest, standing, lying } = laidOut(plot, models);
          if (!sphereTouches(planes, plot.middle, farthest) || !isOverHorizon(eye, plot.middle, farthest)) continue;
          for (const laid of standing.inView(planes)) consider(laid, until);
          lying.forEach((before, place) => {
            const now = lyingOf(before.plant);
            const laid = now === before.lying ? before : laidPlant(before.plant, models, now);
            lying[place] = laid;
            lies.push(laid);
            consider(laid, until);
          });
        }
      };
      look(standing, Number.POSITIVE_INFINITY);
      look(low, WOOD_SEEN.lowUntil);
      let crowned = 0;
      count = 0;
      runs.forEach((seen) => seen.sort((one, other) => one.metres - other.metres));
      return [...runs.entries()].sort(([, [one]], [, [other]]) => one!.metres - other!.metres).map(([key, seen]): WoodRun => {
        const model = models[Math.floor(key / WOOD_SEEN.steps)]!;
        const first = count;
        plants = larger(plants, (count + seen.length) * WOOD_INSTANCE_FLOATS);
        for (const { laid: { plant: { crown }, row }, share } of seen) {
          const at = count * WOOD_INSTANCE_FLOATS;
          plants.set(row, at);
          plants[at + ROW.share] = share;
          if (crown) {
            crowns = larger(crowns, (crowned + 1) * CROWN_FLOATS);
            crowns.set(crown, crowned * CROWN_FLOATS);
            plants[at + ROW.crown] = crowned;
            crowned += 1;
          }
          count += 1;
        }
        return { model, first, count: seen.length, leaves: Math.ceil(model.leaves * seen.reduce((most, { share }) => Math.max(most, share), 0)), leafShape: leafShapeOf(seen[0]!.laid.plant.kind, key % WOOD_SEEN.steps, isPlain), solid: solidOf(model, key % WOOD_SEEN.steps, isPlain) };
      });
    },
    plants: () => plants,
    crowns: () => crowns,
    count: () => count,
    stillLies: () => lain.every(({ plant, lying }) => lyingOf(plant) === lying),
  };
}
