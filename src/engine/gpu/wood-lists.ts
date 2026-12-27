/** @central Which plants of the woods a lens sees, and how many of its leaves each one shows. Plants of one model that show about as many leaves are drawn together; from `coarseFrom` on such a run has plain leaves and a coarse trunk, and a lens that only casts shade sees every plant that way. Every plant is judged by the ball its own model was measured to fill, with room for its largest leaves and the wind; `CROWNS` only says how large a crown is when its leaves are thinned. The bushes in `FINE` are all small leaves, and thick: they show them as plain ones almost from the start, for a narrow leaf looks the same plain. Trees and stones stand firm when the being passes, and every other plant bends. */
import { modelOf, WOOD_MODELS, type WoodKind, type WoodModel } from '../mesh/woodland/models.ts';
import { sphereTouches, type Plane } from '../math/frustum.ts';
import { add, anyPerpendicular, cross, distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import type { WoodPlant, WoodPlot } from '../world/woodland/index.ts';
import { FULL_TURN } from '../world/turns.ts';
import { CROWN_FLOATS, CROWNLESS, WOOD_INSTANCE_FLOATS, WOOD_PAINT } from './shaders/wood-plants.wgsl.ts';

export const WOOD_SEEN = { wholeWithin: 4.8, thinsBy: 1.45, smallWhole: 2.2, fewest: 0.012, perHalving: 2, steps: 13, coarseFrom: 3, sways: 1.12, lowUntil: 46, lowFades: 0.7, fine: { keeps: 0.95, casts: 0.6, coarseFrom: 1 } } as const;

export interface WoodLens {
  readonly eye: Vec3;
  readonly planes: readonly Plane[];
  readonly detail: number;
  readonly isCasting?: boolean;
  readonly onlyTrees?: boolean;
}

export interface WoodRun {
  readonly model: WoodModel;
  readonly first: number;
  readonly count: number;
  readonly leaves: number;
  readonly isCoarse: boolean;
}

export interface WoodLists {
  readonly sort: (standing: readonly WoodPlot[], low: readonly WoodPlot[], lens: WoodLens, models: readonly WoodModel[]) => readonly WoodRun[];
  readonly plants: () => Float32Array<ArrayBuffer>;
  readonly crowns: () => Float32Array<ArrayBuffer>;
  readonly count: () => number;
}

const CROWNS: Partial<Record<string, number>> = { oldTree: 11, golden: 12, conifer: 8, autumn: 6, stack: 26, bottlebrush: 5.5, threadleaf: 5, goldenCane: 4, dewdrop: 3.4, bougainvillea: 3.4 };

const STANDS_FIRM: ReadonlySet<string> = new Set(['oldTree', 'golden', 'conifer', 'autumn', 'ivy', 'stone', 'wetStone', 'boulder', 'stack']);
const FINE: ReadonlySet<string> = new Set(['bottlebrush', 'threadleaf', 'dewdrop', 'bougainvillea']);

export const leavesShown = (metres: number, size: number, detail: number): number => Math.max(WOOD_SEEN.fewest, Math.min(1, ((WOOD_SEEN.wholeWithin * size * detail) / Math.max(metres, 0.1)) ** WOOD_SEEN.thinsBy));

export const reachShown = ({ ball, longestLeaf }: WoodModel, size: number, share: number): number => (ball.reach + longestLeaf * (share ** -WOOD_PAINT.fewerGrow - 1)) * size * WOOD_SEEN.sways;

const stepOf = (share: number): number => Math.min(WOOD_SEEN.steps - 1, Math.floor(-Math.log2(share) * WOOD_SEEN.perHalving));

export function createWoodLists(): WoodLists {
  let plants = new Float32Array(1024 * WOOD_INSTANCE_FLOATS);
  let crowns = new Float32Array(64 * CROWN_FLOATS);
  let count = 0;
  const measured = new WeakMap<WoodPlot, number>();
  const farthestIn = (plot: WoodPlot, models: readonly WoodModel[]): number => {
    const known = measured.get(plot) ?? plot.plants.reduce((most, { kind, own, size, foot }) => {
      const model = models[modelOf(kind as WoodKind, own)]!;
      return Math.max(most, distanceBetween(foot, plot.middle) + model.ball.height * size + reachShown(model, size, WOOD_SEEN.fewest));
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
    sort: (standing, low, { eye, planes, detail, isCasting = false, onlyTrees = false }, models) => {
      const runs = new Map<number, { readonly plant: WoodPlant; readonly share: number }[]>();
      const look = (plots: readonly WoodPlot[], until: number): void => plots.forEach((plot) => {
        const farthest = farthestIn(plot, models);
        if (!sphereTouches(planes, plot.middle, farthest) || !isOverHorizon(eye, plot.middle, farthest)) return;
        plot.plants.forEach((plant) => {
          if (onlyTrees && !CROWNS[plant.kind]) return;
          const metres = distanceBetween(plant.foot, eye);
          if (metres > until) return;
          const whole = (CROWNS[plant.kind] ? Math.sqrt(CROWNS[plant.kind]!) / 1.6 : WOOD_SEEN.smallWhole) * (FINE.has(plant.kind) ? WOOD_SEEN.fine[isCasting ? 'casts' : 'keeps'] : 1);
          const share = leavesShown(metres, whole, detail);
          const which = modelOf(plant.kind as WoodKind, plant.own);
          const model = models[which]!;
          if (!sphereTouches(planes, add(plant.foot, scale(plant.up, model.ball.height * plant.size)), reachShown(model, plant.size, share))) return;
          const key = which * WOOD_SEEN.steps + stepOf(share);
          const run = runs.get(key);
          if (run) run.push({ plant, share });
          else runs.set(key, [{ plant, share }]);
        });
      });
      look(standing, Number.POSITIVE_INFINITY);
      look(low, WOOD_SEEN.lowUntil);
      let crowned = 0;
      count = 0;
      return [...runs.entries()].map(([key, seen]): WoodRun => {
        const model = models[Math.floor(key / WOOD_SEEN.steps)]!;
        const first = count;
        plants = larger(plants, (count + seen.length) * WOOD_INSTANCE_FLOATS);
        seen.forEach(({ plant: { kind, foot, up, size, own, crown }, share }) => {
          const east = anyPerpendicular(up);
          const north = cross(up, east);
          const turn = crown ? 0 : own * WOOD_MODELS.variants * FULL_TURN;
          const ahead = normalize(add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn))));
          if (crown) {
            crowns = larger(crowns, (crowned + 1) * CROWN_FLOATS);
            crowns.set(crown, crowned * CROWN_FLOATS);
          }
          plants.set([...foot, size, ...ahead, own, share, crown ? crowned : CROWNLESS[STANDS_FIRM.has(kind) ? 'firm' : 'yields'], model.firstLeaf, Math.max(1, model.leaves)], count * WOOD_INSTANCE_FLOATS);
          crowned += crown ? 1 : 0;
          count += 1;
        });
        return { model, first, count: seen.length, leaves: Math.ceil(model.leaves * seen.reduce((most, { share }) => Math.max(most, share), 0)), isCoarse: isCasting || key % WOOD_SEEN.steps >= (FINE.has(seen[0]!.plant.kind) ? WOOD_SEEN.fine.coarseFrom : WOOD_SEEN.coarseFrom) };
      });
    },
    plants: () => plants,
    crowns: () => crowns,
    count: () => count,
  };
}
