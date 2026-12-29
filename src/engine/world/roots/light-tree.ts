/** @central The tree of light in the middle of the far caves. It stands on the islet in the lake, its crown shines blue into the hall round it, crystals grow about its foot, and lotuses glow on the still water. LIGHT_TREE is where it stands and how it grows, LOTUSES and CRYSTALS where its company is; the meshes, the light on the stone and the feet all read the same numbers. */
import { diceOf } from '../sanctuary-plan.ts';
import { type Crystal, type CrystalCluster, standsClear, type UprightBody } from '../crystal/crystal-cluster.ts';
import { farFloor, FAR_CAVE } from './far-cave.ts';
import { apartIn, type BiomeRules } from '../placement-rules.ts';
import { FAR_LAKE, pastLake } from './cave-rivers.ts';
import { planFrom, postsOf, type TreeRecipe } from './jungle-trees.ts';
import type { Spot } from './root-plan.ts';

export const LIGHT_TREE = {
  at: FAR_CAVE.islet.at,
  foot: FAR_CAVE.low + FAR_CAVE.islet.rises - 0.4,
  heart: 33,
  seed: 4711,
  recipe: {
    skin: { rounds: 2, sides: 1.2, longest: 2.4, joins: 1.5, flutes: { deep: 0.16, across: 0.5, along: 3.2 }, from: 0.08 },
    dwellers: { bromeliads: [54, 14], nests: [20, 8], ferns: [46, 6], orchids: [34, 0], climbers: [5, 0], fringe: [900, 200], tufts: [1600, 0], lianas: [46, 14], stranglers: [22, 12], tuft: { blades: 5, long: [0.05, 0.13], spread: 0.09, settles: 0.02 }, tuftsUpTo: 13, from: 2.6 },
    forms: 1, tall: 47, forks: 25, girth: 1.75, leans: 3, wanders: 2.6, chaos: 1.1,
    buttresses: { count: [6, 7], tall: [4, 8], reach: [3.4, 5.2], bends: 1, sinks: 1.95 },
    limbs: { count: 34, from: 0.56, long: [10, 23], rises: [0.1, 1.3], levels: 0.14, twists: 0.34, thick: [0.18, 0.46], tapers: 0.05 },
    leaves: { long: 0.95, per: 1 },
  } satisfies TreeRecipe,
} as const;

export const LOTUSES = { count: 64, wide: [0.55, 1.05], deepest: -1.2, apart: 2.6, ring: [13, 44], seed: 4801 } as const;
export const CRYSTALS = { clusters: 15, each: [4, 8], ring: [6.5, 12.5], tall: [0.7, 2.9], girth: [0.12, 0.34], leans: 0.55, tries: 9, sidestep: 0.05, sorts: ['auraQuartz', 'quartz', 'flint', 'auraQuartz', 'amethyst'], seed: 4903 } as const;

export const LIGHT_GARDEN: BiomeRules = {
  borders: [],
  elements: {
    lotus: { room: { stem: 0, spread: LOTUSES.apart / 2, from: 0, to: 0.6 }, suits: [({ wet }) => wet >= 1] },
    crystal: { room: { stem: CRYSTALS.girth[1], spread: CRYSTALS.girth[1], from: 0, to: CRYSTALS.tall[1] }, suits: [({ wet }) => wet < 1], touches: ['crystal'] },
  },
};

export const lightTreePlan = planFrom(LIGHT_TREE.recipe, LIGHT_TREE.seed);

export interface LightTreePost extends UprightBody {
  readonly y: number;
}

export const lightTreePosts = (): readonly LightTreePost[] => postsOf(lightTreePlan, (x, z) => farFloor(x + LIGHT_TREE.at[0], z + LIGHT_TREE.at[1]) - LIGHT_TREE.foot).map(([aside, along, girth]) => {
  const [x, z] = [aside + LIGHT_TREE.at[0], along + LIGHT_TREE.at[1]];
  return { x, y: Math.min(LIGHT_TREE.foot, farFloor(x, z)), z, girth };
});

export interface Lotus {
  readonly at: Spot;
  readonly wide: number;
  readonly turn: number;
}

const LOTUS = { kind: 'lotus', size: 1 } as const;
const lotusesApart = apartIn(LIGHT_GARDEN)(LOTUS, LOTUS);
const crystalFromLotus = apartIn(LIGHT_GARDEN)(LOTUS, { kind: 'crystal', size: 1 });

export function lotuses(): readonly Lotus[] {
  const { count, wide, deepest, ring, seed } = LOTUSES;
  const dice = diceOf(seed, 1);
  const grown: Lotus[] = [];
  for (let tried = 0; tried < count * 12 && grown.length < count; tried++) {
    const [turn, reach] = [dice() * 2 * Math.PI, ring[0] + (ring[1] - ring[0]) * dice()];
    const [x, z] = [LIGHT_TREE.at[0] + Math.cos(turn) * reach, LIGHT_TREE.at[1] + Math.sin(turn) * reach];
    if (pastLake(x, z) > deepest || grown.some(({ at }) => Math.hypot(at[0] - x, at[2] - z) < lotusesApart)) continue;
    grown.push({ at: [x, FAR_LAKE.level, z], wide: wide[0] + (wide[1] - wide[0]) * dice() ** 1.5, turn: dice() * 2 * Math.PI });
  }
  return grown;
}

export const lightTreeWood = (): readonly UprightBody[] => lightTreePosts();

export function crystalClusters(): readonly CrystalCluster[] {
  const { clusters, each, ring, tall, girth, leans, seed, sorts, tries, sidestep } = CRYSTALS;
  const dice = diceOf(seed, 1);
  const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;
  const taken: readonly UprightBody[] = [...lightTreeWood(), ...lotuses().map(({ at: [x, , z] }): UprightBody => ({ x, z, girth: crystalFromLotus }))];
  const grownAt = (turn: number): readonly Crystal[] => {
    const reach = between(ring, dice());
    const large = 0.45 + 0.55 * dice();
    return Array.from({ length: Math.round(between(each, dice())) }, (_, own): Crystal => {
      const [aside, way] = [own === 0 ? 0 : 0.25 + 0.7 * dice(), dice() * 2 * Math.PI];
      const [x, z] = [LIGHT_TREE.at[0] + Math.cos(turn) * reach + Math.cos(way) * aside, LIGHT_TREE.at[1] + Math.sin(turn) * reach + Math.sin(way) * aside];
      const share = own === 0 ? 1 : 0.25 + 0.5 * dice();
      return { foot: [x, farFloor(x, z) - 0.25, z], toward: [Math.cos(way) * leans * aside, 1, Math.sin(way) * leans * aside], tall: between(tall, share) * large + 0.3, girth: between(girth, share) * (0.6 + 0.4 * large) };
    });
  };
  return Array.from({ length: clusters }, (_, cluster): CrystalCluster => {
    const turn = ((cluster + 0.7 * dice()) / clusters) * 2 * Math.PI;
    const stands = Array.from({ length: tries }, (__, step) => grownAt(turn + sidestep * Math.ceil(step / 2) * (step % 2 ? 1 : -1)).filter((crystal) => standsClear(crystal, taken)));
    const fullest = stands.reduce((most, grown) => (grown.length > most.length ? grown : most));
    return { crystals: fullest, sort: sorts[cluster % sorts.length]!, room: 0, light: [0, 0, 0] };
  }).filter(({ crystals: grown }) => grown.length > 0);
}

export const crystals = (): readonly Crystal[] => crystalClusters().flatMap(({ crystals: grown }) => grown);
