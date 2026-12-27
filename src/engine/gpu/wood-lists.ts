/** @central Which plants of the woods a lens sees, and how many of its leaves each one shows. Plants of one model that show about as many leaves are drawn together; from `coarseFrom` on such a run has plain leaves and a coarse trunk, and a lens that only casts shade sees every plant that way. The bushes in `FINE` are all small leaves, and thick: they show them as plain ones almost from the start, for a narrow leaf looks the same plain. */
import { modelOf, WOOD_MODELS, type WoodKind, type WoodModel } from '../mesh/woodland/models.ts';
import { sphereTouches, type Plane } from '../math/frustum.ts';
import { add, anyPerpendicular, cross, distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import type { WoodPlant, WoodPlot } from '../world/woodland/index.ts';
import { FULL_TURN } from '../world/turns.ts';
import { CROWN_FLOATS, WOOD_INSTANCE_FLOATS } from './shaders/wood-plants.wgsl.ts';

export const WOOD_SEEN = { wholeWithin: 4.8, thinsBy: 1.45, smallWhole: 2.2, fewest: 0.012, perHalving: 2, steps: 13, coarseFrom: 3, tallest: 20, lowUntil: 46, lowFades: 0.7, fine: { keeps: 0.95, casts: 0.6, coarseFrom: 1 } } as const;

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

const REACHES: Partial<Record<string, number>> = { oldTree: 11, golden: 12, conifer: 8, autumn: 6, stack: 26, bottlebrush: 5.5, threadleaf: 5, goldenCane: 4, dewdrop: 3.4, bougainvillea: 3.4 };

const FINE: ReadonlySet<string> = new Set(['bottlebrush', 'threadleaf', 'dewdrop', 'bougainvillea']);

export const leavesShown = (metres: number, size: number, detail: number): number => Math.max(WOOD_SEEN.fewest, Math.min(1, ((WOOD_SEEN.wholeWithin * size * detail) / Math.max(metres, 0.1)) ** WOOD_SEEN.thinsBy));

const stepOf = (share: number): number => Math.min(WOOD_SEEN.steps - 1, Math.floor(-Math.log2(share) * WOOD_SEEN.perHalving));

export function createWoodLists(): WoodLists {
  let plants = new Float32Array(1024 * WOOD_INSTANCE_FLOATS);
  let crowns = new Float32Array(64 * CROWN_FLOATS);
  let count = 0;
  const larger = (data: Float32Array<ArrayBuffer>, floats: number): Float32Array<ArrayBuffer> => {
    if (floats <= data.length) return data;
    const grown = new Float32Array(Math.max(floats, data.length * 2));
    grown.set(data);
    return grown;
  };
  return {
    sort: (standing, low, { eye, planes, detail, isCasting = false, onlyTrees = false }, models) => {
      const runs = new Map<number, { readonly plant: WoodPlant; readonly share: number }[]>();
      const look = (plots: readonly WoodPlot[], until: number): void => plots.forEach(({ middle, reach, plants: grown }) => {
        if (!sphereTouches(planes, middle, reach + WOOD_SEEN.tallest) || !isOverHorizon(eye, middle, reach + WOOD_SEEN.tallest)) return;
        grown.forEach((plant) => {
          if (onlyTrees && !REACHES[plant.kind]) return;
          const metres = distanceBetween(plant.foot, eye);
          if (metres > until) return;
          const wide = (REACHES[plant.kind] ?? 1.2) * plant.size;
          if (!sphereTouches(planes, add(plant.foot, scale(plant.up, wide * 0.6)), wide)) return;
          const whole = (REACHES[plant.kind] ? Math.sqrt(REACHES[plant.kind]!) / 1.6 : WOOD_SEEN.smallWhole) * (FINE.has(plant.kind) ? WOOD_SEEN.fine[isCasting ? 'casts' : 'keeps'] : 1);
          const share = leavesShown(metres, whole, detail);
          const key = modelOf(plant.kind as WoodKind, plant.own) * WOOD_SEEN.steps + stepOf(share);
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
        seen.forEach(({ plant: { foot, up, size, own, crown }, share }) => {
          const east = anyPerpendicular(up);
          const north = cross(up, east);
          const turn = crown ? 0 : own * WOOD_MODELS.variants * FULL_TURN;
          const ahead = normalize(add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn))));
          if (crown) {
            crowns = larger(crowns, (crowned + 1) * CROWN_FLOATS);
            crowns.set(crown, crowned * CROWN_FLOATS);
          }
          plants.set([...foot, size, ...ahead, own, share, crown ? crowned : -1, model.firstLeaf, Math.max(1, model.leaves)], count * WOOD_INSTANCE_FLOATS);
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
