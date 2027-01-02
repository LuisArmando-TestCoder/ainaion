/** @central Which trees a lens sees, and in which band. Plots beyond the horizon, outside the view or behind a portal are passed over whole; every tree left is written once for each band it stands in, so a tree between two bands is in both lists while one gives way to the other. Trees that may stand between the lens and the being are set apart, because only they are drawn see-through. That is judged on the ground plan, so a lens up in a crown counts as standing in that tree. How far a tree is, is how far its standing stem is, so whoever climbs it has its finest shape in hand up to the top. */
import { sphereTouches, type Plane } from '../math/frustum.ts';
import { standsIn } from '../math/parts-seen.ts';
import type { TreeParts } from '../mesh/forest/tree-parts.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { BAND_NAMES, bandShare, BANDS, FOREST, KINDS, packedShown, standsOfBand, TREE_KINDS, type Band, type Plot, type PlantedTree } from '../world/forest.ts';
import { packedSlope } from '../world/rooted.ts';
import { liftedOn } from '../world/tree-ground.ts';
import { PLANET } from '../world/terrain-params.ts';
import { INSTANCE_FLOATS } from './shaders/forest.wgsl.ts';

export interface BandShown {
  readonly share: number;
  readonly stands: number;
}

export interface TreeLens {
  readonly eye: Vec3;
  readonly planes: readonly Plane[];
  readonly being?: Vec3;
  readonly bandOf?: (metres: number, band: Band) => BandShown;
}

export interface TreeRun {
  readonly model: number;
  readonly band: Band;
  readonly first: number;
  readonly count: number;
  readonly isVeiling: boolean;
}

export function easedReach(before: { readonly reach: number; readonly seconds: number } | undefined, wanted: number, seconds: number, perSecond: number): number {
  if (!before || seconds < before.seconds) return wanted;
  const most = (seconds - before.seconds) * perSecond;
  return before.reach + Math.min(most, Math.max(-most, wanted - before.reach));
}

export const MODEL_COUNT = TREE_KINDS.length * FOREST.variants;
export const modelOf = ({ kind, variant }: Pick<PlantedTree, 'kind' | 'variant'>): number => TREE_KINDS.indexOf(kind) * FOREST.variants + variant;

const TALLEST = Math.max(...TREE_KINDS.map((kind) => KINDS[kind].tall)) * FOREST.largest;
const FARTHEST = Math.max(...BAND_NAMES.map((band) => BANDS[band].until)) * 1.2;

function overHorizon(plot: Plot, eye: Vec3, eyeUp: Vec3): boolean {
  const sees = Math.acos(Math.min(1, PLANET.radius / Math.max(PLANET.radius, length(eye)))) + Math.acos(PLANET.radius / (plot.top + TALLEST));
  return Math.acos(Math.min(1, Math.max(-1, dot(plot.middle, eyeUp)))) > sees + plot.reach / PLANET.radius;
}

export function metresToStem({ foot, up, kind, size }: PlantedTree, eye: Vec3): number {
  const high = Math.min(KINDS[kind].tall * size, Math.max(0, dot(sub(eye, foot), up)));
  return distanceBetween(add(foot, scale(up, high)), eye);
}

export const shownIn = (metres: number, band: Band): BandShown => ({ share: bandShare(band, metres), stands: standsOfBand(band, metres) });

export type PartsOfModel = (model: number) => TreeParts;

const CLAIMED = TREE_KINDS.map((kind): TreeParts => {
  const whole = { part: 0, middle: [0, KINDS[kind].tall / 2, 0] as const, reach: KINDS[kind].reach + KINDS[kind].tall / 2 };
  const atOnce = { whole, parts: [whole] };
  return { branchByBranch: atOnce, atOnce };
});
const asClaimed: PartsOfModel = (model) => CLAIMED[Math.floor(model / FOREST.variants)]!;

function standsBetween({ foot, up, kind, size }: PlantedTree, eye: Vec3, being: Vec3 | undefined): boolean {
  if (!being) return false;
  const [toTree, way] = [tangentPart(sub(foot, eye), up), tangentPart(sub(being, eye), up)];
  const share = Math.min(1, Math.max(0, dot(toTree, way) / Math.max(1e-3, dot(way, way))));
  return distanceBetween(toTree, scale(way, share)) < (KINDS[kind].reach + 1) * size;
}

export interface TreeLists {
  readonly sort: (plots: readonly Plot[], lens: TreeLens) => readonly TreeRun[];
  readonly data: () => Float32Array<ArrayBuffer>;
  readonly count: () => number;
}

export function createTreeLists(partsOf: PartsOfModel = asClaimed): TreeLists {
  let data = new Float32Array(1024 * INSTANCE_FLOATS);
  let count = 0;
  const lists = BAND_NAMES.map((band) => ({ band, models: Array.from({ length: MODEL_COUNT }, () => ({ trees: [] as PlantedTree[], shown: [] as BandShown[] })) }));
  const write = (tree: PlantedTree, shown: BandShown): void => {
    if ((count + 1) * INSTANCE_FLOATS > data.length) {
      const larger = new Float32Array(data.length * 2);
      larger.set(data);
      data = larger;
    }
    const { foot, ahead } = tree;
    data.set([foot[0], foot[1], foot[2], tree.size, ahead[0], ahead[1], ahead[2], tree.own, tree.wide, packedShown(shown), TREE_KINDS.indexOf(tree.kind), packedSlope(tree.lies)], count * INSTANCE_FLOATS);
    count += 1;
  };
  return {
    sort: (plots, { eye, planes, being, bandOf = shownIn }) => {
      const eyeUp = normalize(eye);
      for (const { models } of lists) for (const list of models) list.trees.length = list.shown.length = 0;
      for (const plot of plots) {
        if (overHorizon(plot, eye, eyeUp) || !sphereTouches(planes, plot.centre, plot.reach)) continue;
        const { looksFarther = 1 } = plot;
        for (const tree of plot.trees) {
          const metres = metresToStem(tree, eye);
          if (metres > FARTHEST) continue;
          const { branchByBranch, atOnce } = partsOf(modelOf(tree));
          const isSpeck = bandOf(metres * looksFarther, 'speck').share > 0;
          if (!standsIn(planes, isSpeck ? atOnce : branchByBranch, tree, liftedOn(tree.lies, tree.size))) continue;
          for (const { band, models } of lists) {
            const shown = bandOf(metres * looksFarther, band);
            if (shown.share <= 0) continue;
            const list = models[modelOf(tree)]!;
            list.trees.push(tree);
            list.shown.push(shown);
          }
        }
      }
      count = 0;
      return lists.flatMap(({ band, models }) => models.flatMap(({ trees, shown }, model): readonly TreeRun[] => {
        if (trees.length === 0) return [];
        return [false, true].flatMap((isVeiling): readonly TreeRun[] => {
          const first = count;
          trees.forEach((tree, index) => {
            if (standsBetween(tree, eye, being) === isVeiling) write(tree, shown[index]!);
          });
          return count > first ? [{ model, band, first, count: count - first, isVeiling }] : [];
        });
      }));
    },
    data: () => data,
    count: () => count,
  };
}
