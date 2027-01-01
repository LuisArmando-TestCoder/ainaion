/** @central What is left where a tree stood: a tiny sprout with two seed leaves, whose rosette unfolds and which then forks into a sapling. It is drawn at its true size, and fades into the trunk of the young tree that takes its place. */
import type { Vec3 } from '../../math/vec3.ts';
import { limbLine, type RingedLine } from '../../mappings/geometry/index.ts';
import type { FloraPaint } from '../../world/sanctuary-paint.ts';
import { TREE_PAINT } from '../../world/sanctuary-paint.ts';
import { diceOf, floorAt, type Dice, type SanctuaryPlan } from '../../world/sanctuary-plan.ts';
import { crossOf, unitOf, type Brush } from './brush.ts';
import { forked, phyllotaxis, type Node } from './growth-rules.ts';
import { at, outward, pick, plus, spread, UP } from './polar.ts';
import type { Chore } from './stone.ts';

export const SEEDLING = {
  stemHeight: 0.24,
  seedLeaf: 0.17,
  rosetteLeaves: 14,
  rosetteLeaf: 0.26,
  rosetteBorn: [0.06, 0.15],
  shootLength: 0.85,
  shootWide: 0.045,
  shootLevels: 5,
  shootBorn: [0.13, 0.33],
  leavesFromDepth: 2,
  leavesEachNode: 2,
  leaf: 0.24,
  seenFrom: 1,
} as const;

const shootLine = (nodes: readonly Pick<Node, 'at' | 'wide'>[]): RingedLine => limbLine({ points: nodes.map(({ at: middle }) => middle), girths: nodes.map(({ wide }) => wide) }, 0);

function leafAt(brush: Brush, root: Vec3, reach: Vec3, size: number, colour: readonly [number, number, number], born: number, dice: Dice): void {
  const across = unitOf(crossOf(reach, UP));
  brush.dab({ at: plus(root, reach, size * 0.45), normal: unitOf(crossOf(across, reach)), along: reach, wide: size * 0.52, tall: size, sway: 0.02 }, { colour, stuff: 'sprout', own: dice(), born });
}

export function seedlingChore(brush: Brush, plan: SanctuaryPlan, flora: FloraPaint): Chore {
  return () => {
    const dice = diceOf(plan.seed, 120);
    const foot: Vec3 = [0, floorAt(plan, 0), 0];
    const green = { colour: flora.greens[0]!, stuff: 'shoot' } as const;
    const stem = [0, 1, 2, 3].map((ring) => ({ at: plus(foot, UP, (SEEDLING.stemHeight * ring) / 3), wide: 0.018 - 0.003 * ring }));
    brush.limb({ line: shootLine(stem), form: 'twig', bornAt: () => 0, closest: SEEDLING.seenFrom }, green);
    const tip = plus(foot, UP, SEEDLING.stemHeight);
    for (const side of [0, Math.PI]) leafAt(brush, tip, unitOf(plus(outward(side + 0.4), UP, 0.45)), SEEDLING.seedLeaf, flora.greens[2]!, 0, dice);
    const [firstLeaf, lastLeaf] = SEEDLING.rosetteBorn;
    for (const { angle, lifted, born } of phyllotaxis(SEEDLING.rosetteLeaves, { angle: dice() * 6, lifted: 0.05, born: firstLeaf }, 0.028, (lastLeaf - firstLeaf) / SEEDLING.rosetteLeaves)) {
      leafAt(brush, at(0.015, angle, foot[1] + lifted), unitOf(plus(outward(angle), UP, 0.25 + lifted)), SEEDLING.rosetteLeaf * (1.1 - lifted), pick(flora.greens, dice()), born, dice);
    }
    const [firstShoot, lastShoot] = SEEDLING.shootBorn;
    const bornOf = ({ born }: Node): number => firstShoot + (lastShoot - firstShoot) * born;
    for (const { nodes, depth } of forked({ at: foot, wide: SEEDLING.shootWide, born: 0 }, UP, SEEDLING.shootLength, SEEDLING.shootLevels, 0, dice)) {
      brush.limb({ line: shootLine(nodes), form: 'bough', bornAt: (share) => bornOf(nodes[Math.round(share * (nodes.length - 1))]!), closest: SEEDLING.seenFrom }, depth < 2 ? { ...green, colour: TREE_PAINT.bark[1] } : green);
      if (depth < SEEDLING.leavesFromDepth) continue;
      for (const node of nodes) {
        for (let leaf = 0; leaf < SEEDLING.leavesEachNode; leaf++) {
          const reach = unitOf([spread(dice, 1), 0.35 + spread(dice, 0.5), spread(dice, 1)]);
          leafAt(brush, node.at, reach, SEEDLING.leaf * (0.75 + 0.5 * dice()), depth + 1 === SEEDLING.shootLevels && dice() < 0.35 ? pick(TREE_PAINT.lit, dice()) : pick(flora.greens, dice()), bornOf(node), dice);
        }
      }
    }
  };
}
