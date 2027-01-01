/** @central How a forest tree grows before it has any surface: its limbs, and the clumps its leaves will gather in. Crowned trees are stems that part low down and reach, with short sight and many changes of mind, for the free points of a crown. Leaning trees are thick trunks that lie over from one foot, bend, and only branch near the end. The numbers of both come rolled from tree-recipes.ts. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { Vec3 } from '../../math/vec3.ts';
import type { TreeKind } from '../../world/forest.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import { FULL_TURN } from '../../world/turns.ts';
import { PLACELESS, type Place } from '../../mappings/places/index.ts';
import type { WoodForm } from '../../mappings/geometry/index.ts';
import { unitOf } from '../sanctuary/brush.ts';
import { colonised, forked, GROWTH_RULES, type ColonyRules, type Node } from '../sanctuary/growth-rules.ts';
import { at, outward, plus, spread, UP } from '../sanctuary/polar.ts';
import { inRange, RECIPE_HEARS, TREE_RECIPES, rolled, TREE_ROOTS, type CrownRecipe, type LeaningRecipe, type Rolled } from './tree-recipes.ts';

export const TREE_SKELETON = {
  fineTwig: 0.014,
  tapersBy: 0.75,
  sunk: 0.35,
  stemNodes: 9,
  trunkNodes: 18,
  branchesFrom: 0.6,
  deadLong: [0.6, 1.2],
  step: 0.38,
  spentWithin: 0.62,
  seenWithin: 3.8,
  longest: 40,
  keepsWay: 0.38,
  domes: { from: 0.5, by: 0.9 },
} as const;

export interface Clump {
  readonly at: Vec3;
  readonly wide: number;
  readonly tall: number;
}

export interface Limb {
  readonly nodes: readonly Node[];
  readonly form: WoodForm;
}

export interface Skeleton {
  readonly trunks: readonly Limb[];
  readonly boughs: readonly Limb[];
  readonly roots: readonly Limb[];
  readonly clumps: readonly Clump[];
}

const lineOf = <T>(length: number, itemAt: (share: number, index: number) => T): readonly T[] => Array.from({ length }, (_, index) => itemAt(index / (length - 1), index));
const listOf = <T>(length: number, itemAt: (index: number) => T): readonly T[] => Array.from({ length: Math.floor(length) }, (_, index) => itemAt(index));

function rootsOf(collar: number, rises: number, dice: Dice): readonly Limb[] {
  const { count, spread: long, buried, wide, winds, nodes, leaves } = TREE_ROOTS;
  const total = Math.floor(inRange(count, dice));
  return listOf(total, (root): Limb => {
    const angle = ((root + spread(dice, 0.3)) / total) * FULL_TURN;
    const reach = inRange(long, dice) * collar;
    const [bend, phase] = [spread(dice, winds), dice() * FULL_TURN];
    return {
      form: 'root',
      nodes: lineOf(nodes, (share) => ({
        at: at(collar * (leaves.from + (leaves.to - leaves.from) * smoothstep(0, leaves.by, share)) + reach * share, angle + bend * Math.sin(share * 4 + phase) * share, collar * rises * (1 - share) ** 2.6 - buried * share ** 1.6),
        wide: collar * (wide * (1 - share) ** 0.8 + 0.07) * (leaves.thin + (1 - leaves.thin) * smoothstep(0, leaves.by, share)),
        born: 0,
      })),
    };
  });
}

function pointsIn(clumps: readonly Clump[], each: number, dice: Dice): readonly Vec3[] {
  return clumps.flatMap((clump) => listOf(each, (): Vec3 => {
    const [angle, reach] = [dice() * FULL_TURN, Math.sqrt(dice()) * clump.wide * 0.9];
    return [clump.at[0] + Math.cos(angle) * reach, clump.at[1] + spread(dice, 0.6) * clump.tall, clump.at[2] + Math.sin(angle) * reach];
  }));
}

const domed = (share: number): number => Math.sqrt(1 - TREE_SKELETON.domes.by * Math.max(0, (share - TREE_SKELETON.domes.from) / (1 - TREE_SKELETON.domes.from)) ** 2);

const middleOf = (clumps: readonly Clump[]): Vec3 => clumps.reduce((sum: Vec3, clump) => plus(sum, clump.at, 1 / clumps.length), [0, 0, 0]);

function tapered(limbs: readonly (readonly Node[])[], stout: number): readonly (readonly Node[])[] {
  const thinnest = Math.min(...limbs.flatMap((nodes) => nodes.map(({ wide }) => wide)));
  const { fineTwig, tapersBy } = TREE_SKELETON;
  return limbs.map((nodes) => nodes.map((node) => ({ ...node, wide: fineTwig + (stout - fineTwig) * ((node.wide - thinnest) / Math.max(1e-3, stout - thinnest)) ** tapersBy })));
}

function boughsTo(points: readonly Vec3[], stem: readonly Vec3[], stout: number, strays: number, dice: Dice): readonly Limb[] {
  const { step, spentWithin, seenWithin, longest, keepsWay } = TREE_SKELETON;
  const rules: ColonyRules = { step, spentWithin, seenWithin, longest, keepsWay, strays };
  return tapered(colonised(stem, points, { stout, fine: TREE_SKELETON.fineTwig }, dice, rules), stout).map((nodes) => ({ nodes, form: 'bough' }));
}

function crownClumps(tree: Rolled<CrownRecipe>, lee: Vec3, dice: Dice): readonly Clump[] {
  const first = dice() * FULL_TURN;
  const total = Math.floor(tree.clumps);
  return listOf(total, (index): Clump => {
    const out = Math.sqrt((index + 0.4) / total);
    const wide = tree.clumpWide * (1 + spread(dice, 0.3));
    const height = tree.crownTop - tree.crownFalls * out ** 1.7 - wide * tree.clumpFlat + spread(dice, tree.unevenness);
    const blown = tree.windswept * (height / tree.crownTop) ** 2;
    return { at: plus(at(tree.crownWide * out * (1 + spread(dice, 0.2 * tree.unevenness)), first + index * GROWTH_RULES.goldenAngle + spread(dice, 0.25), height), lee, blown), wide, tall: wide * tree.clumpFlat };
  });
}

function deadBoughs(holders: readonly Limb[], heart: Vec3, count: number, dice: Dice): readonly Limb[] {
  if (holders.length === 0) return [];
  return listOf(count, () => {
    const holder = holders[Math.floor(dice() * holders.length)]!.nodes;
    const from = holder[Math.floor(holder.length * 0.7)]!;
    const heading = unitOf(plus(plus(from.at, heart, -1), [spread(dice, 1), spread(dice, 0.7) + 0.5, spread(dice, 1)], 0.8));
    return forked({ ...from, wide: Math.max(0.03, from.wide * 0.8) }, heading, inRange(TREE_SKELETON.deadLong, dice), 3, 0, dice).map(({ nodes }): Limb => ({ nodes, form: 'bough' }));
  }).flat();
}

function crowned(tree: Rolled<CrownRecipe>, dice: Dice): Skeleton {
  const stems = Math.floor(tree.stems);
  const [first, sway] = [dice() * FULL_TURN, dice() * FULL_TURN];
  const clumps = crownClumps(tree, outward(dice() * FULL_TURN), dice);
  const points = pointsIn(clumps, tree.pointsPerClump, dice);
  const pathOf = (stem: number): readonly Vec3[] => {
    const [rise, out, phase, turns] = [tree.stemRise * (1 + spread(dice, 0.2)), tree.stemSpreads * (1 + spread(dice, 0.35)), dice() * FULL_TURN, tree.stemTurns * (1 + spread(dice, 0.4))];
    const foot = tree.sleeveWide * 0.34 * Math.min(1, stems - 1);
    return lineOf(TREE_SKELETON.stemNodes, (share) => plus(at(foot + out * share ** 1.25, first + (stem / stems) * FULL_TURN + turns * share, rise * share ** 0.9 - 0.1), outward(phase + share * 5), 0.06 * tree.stemRise * Math.sin(share * 6) * share));
  };
  const nearestStem = (point: Vec3): number => {
    const turn = (Math.atan2(point[2], point[0]) - first - tree.stemTurns) / FULL_TURN;
    return ((Math.round(turn * stems) % stems) + stems) % stems;
  };
  const boughs = listOf(stems, (stem) => boughsTo(points.filter((point) => nearestStem(point) === stem), pathOf(stem), tree.stemWide * (1 + spread(dice, 0.15)), tree.gnarls, dice)).flat();
  const holders = boughs.filter(({ nodes }) => nodes.length > 4 && nodes[0]!.wide < 0.14);
  const sleeveTall = tree.sleeveWide * 2.6 + TREE_SKELETON.sunk;
  const sleeve: Limb = { form: 'trunk', nodes: lineOf(8, (share) => ({ at: [Math.sin(share * 2 + sway) * 0.1 * share, share * sleeveTall - TREE_SKELETON.sunk, Math.cos(share * 2 + sway) * 0.1 * share], wide: tree.sleeveWide * (1.12 - 0.42 * share) * domed(share), born: 0 })) };
  return { trunks: [sleeve], boughs: [...boughs, ...deadBoughs(holders, middleOf(clumps), tree.deadBoughs, dice)], roots: rootsOf(tree.sleeveWide, TREE_ROOTS.risesBy.sleeve, dice), clumps };
}

function leaningTrunk(tree: Rolled<LeaningRecipe>, angle: number, share: number, dice: Dice): readonly Node[] {
  const [lean, metres, bend, phase] = [tree.leans * (1 + spread(dice, 0.22)), tree.long * share * (1 + spread(dice, 0.12)), tree.bends * (1 + spread(dice, 0.5)), dice() * FULL_TURN];
  const step = metres / (TREE_SKELETON.trunkNodes - 1);
  let place: Vec3 = plus([0, -TREE_SKELETON.sunk, 0], outward(angle), 0.12);
  return lineOf(TREE_SKELETON.trunkNodes, (along) => {
    const tilt = lean * (1 - tree.straightens * along) + 0.16 * Math.sin(along * 5 + phase);
    const heading = plus(plus([0, 0, 0], UP, Math.cos(tilt)), outward(angle + bend * along), Math.sin(tilt));
    const here = place;
    place = plus(place, heading, step);
    return { at: here, wide: tree.wide * (0.72 + 0.28 * share) * (1 - tree.narrows * along) + 0.16 * Math.exp(-along * 9), born: 0 };
  });
}

function leaning(tree: Rolled<LeaningRecipe>, dice: Dice): Skeleton {
  const first = dice() * FULL_TURN;
  const trunks = listOf(tree.trunks, (trunk) => leaningTrunk(tree, first + trunk * (1.5 + dice()), 1 - 0.16 * trunk, dice));
  const grown = trunks.map((nodes) => {
    const tip = nodes[nodes.length - 1]!.at;
    const total = Math.floor(tree.clumps);
    const clumps = listOf(total, (index): Clump => {
      const wide = tree.clumpWide * (1 + spread(dice, 0.3));
      const out = tree.clumpsReach * Math.sqrt((index + 0.2) / total);
      return { at: plus(plus(tip, outward(index * GROWTH_RULES.goldenAngle + first), out), UP, 0.35 + spread(dice, 0.7)), wide, tall: wide * tree.clumpFlat };
    });
    const stem = nodes.slice(Math.floor(nodes.length * TREE_SKELETON.branchesFrom));
    return { clumps, boughs: boughsTo(pointsIn(clumps, tree.pointsPerClump, dice), stem.map((node) => node.at), stem[0]!.wide * 0.6, tree.gnarls, dice) };
  });
  return { trunks: trunks.map((nodes) => ({ nodes, form: 'trunk' as const })), boughs: grown.flatMap((each) => each.boughs), roots: rootsOf(tree.wide, TREE_ROOTS.risesBy.leaning, dice), clumps: grown.flatMap((each) => each.clumps) };
}

export function skeletonOf(kind: TreeKind, dice: Dice, place: Place = PLACELESS): Skeleton {
  const recipe: CrownRecipe | LeaningRecipe = TREE_RECIPES[kind];
  return recipe.grows === 'crowned' ? crowned(rolled(recipe, dice, RECIPE_HEARS, place), dice) : leaning(rolled(recipe, dice, RECIPE_HEARS, place), dice);
}
