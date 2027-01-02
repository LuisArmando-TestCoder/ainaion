/** @central The three recursive rules a tree of a sanctuary grows by, one for each part of its life. A sprout unfolds leaves by phyllotaxis: each leaf is the last one turned by the golden angle and lifted a little. A sapling forks as an L-system: every shoot ends in smaller shoots like itself. The limbs of the tree colonise space: twigs reach for free points of the crown, and a point is spent once a twig is near it, so the limbs run where the leaves will be. Roots (`rootsFrom`) are the same for every tree that stands free: they leave the trunk high and wide, bend, run along the ground, part into thinner ones that start inside the thicker, and go under before they end, so nobody sees a tip. Every node knows when it is born, as a share of its rule's own time. */
import type { Vec3 } from '../../math/vec3.ts';
import { type Dice } from '../../world/sanctuary-plan.ts';
import { FULL_TURN } from '../../world/turns.ts';
import { crossOf, unitOf } from './brush.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { at as around, inRange, mixed, plus, type Range, spread } from './polar.ts';

export const GROWTH_RULES = {
  goldenAngle: 2.399963,
  forkShrinks: 0.74,
  forkOpens: 0.62,
  forkBends: 0.12,
  forkRings: 4,
  colonyStep: 0.42,
  colonySpentWithin: 0.75,
  colonySeenWithin: 7,
  colonyLongest: 60,
  colonyKeepsWay: 0.45,
  colonyStrays: 0.12,
  pipePower: 2.3,
} as const;

export interface Leaf {
  readonly angle: number;
  readonly lifted: number;
  readonly born: number;
}

export function phyllotaxis(left: number, leaf: Leaf, liftEach: number, bornEach: number): readonly Leaf[] {
  if (left === 0) return [];
  return [leaf, ...phyllotaxis(left - 1, { angle: leaf.angle + GROWTH_RULES.goldenAngle, lifted: leaf.lifted + liftEach, born: leaf.born + bornEach }, liftEach, bornEach)];
}

export interface Node {
  readonly at: Vec3;
  readonly wide: number;
  readonly born: number;
}

export interface Shoot {
  readonly nodes: readonly Node[];
  readonly depth: number;
}

function aside(heading: Vec3, turn: number): Vec3 {
  const across = unitOf(crossOf(heading, Math.abs(heading[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const over = crossOf(heading, across);
  return unitOf([0, 1, 2].map((axis) => across[axis]! * Math.cos(turn) + over[axis]! * Math.sin(turn)) as unknown as Vec3);
}

export function forked(from: Node, heading: Vec3, length: number, levels: number, depth: number, dice: Dice): readonly Shoot[] {
  const bend = aside(heading, dice() * FULL_TURN);
  const bornEach = 1 / levels;
  const thinner = from.wide * GROWTH_RULES.forkShrinks;
  const nodes = Array.from({ length: GROWTH_RULES.forkRings }, (_, ring): Node => {
    const share = ring / (GROWTH_RULES.forkRings - 1);
    return { at: plus(plus(from.at, heading, length * share), bend, length * GROWTH_RULES.forkBends * Math.sin(share * Math.PI)), wide: from.wide + (thinner - from.wide) * share, born: (depth + share) * bornEach };
  });
  const tip = nodes[nodes.length - 1]!;
  if (depth + 1 >= levels) return [{ nodes, depth }];
  const turn = dice() * FULL_TURN;
  const children = depth % 2 === 0 ? 3 : 2;
  const shoots = Array.from({ length: children }, (_, child) => {
    const opened = unitOf(plus(heading, aside(heading, turn + (child / children) * FULL_TURN), GROWTH_RULES.forkOpens * (0.8 + 0.4 * dice())));
    return forked(tip, opened, length * GROWTH_RULES.forkShrinks * (0.9 + 0.2 * dice()), levels, depth + 1, dice);
  });
  return [{ nodes, depth }, ...shoots.flat()];
}

export interface ColonyRules {
  readonly step: number;
  readonly spentWithin: number;
  readonly seenWithin: number;
  readonly longest: number;
  readonly keepsWay: number;
  readonly strays: number;
}

const { colonyStep, colonySpentWithin, colonySeenWithin, colonyLongest, colonyKeepsWay, colonyStrays } = GROWTH_RULES;
const COLONY: ColonyRules = { step: colonyStep, spentWithin: colonySpentWithin, seenWithin: colonySeenWithin, longest: colonyLongest, keepsWay: colonyKeepsWay, strays: colonyStrays };

interface Twig {
  readonly at: Vec3;
  readonly parent: number;
  readonly heading: Vec3;
  readonly reached: number;
}

const apart = (a: Vec3, b: Vec3): number => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);

function spreadThrough(twigs: readonly Twig[], points: readonly Vec3[], left: number, dice: Dice, rules: ColonyRules): readonly Twig[] {
  if (left === 0 || points.length === 0) return twigs;
  const pulls = new Map<number, Vec3>();
  for (const point of points) {
    let nearest = -1;
    let closest = rules.seenWithin;
    twigs.forEach((twig, index) => {
      const away = apart(twig.at, point);
      if (away < closest) [nearest, closest] = [index, away];
    });
    if (nearest < 0) continue;
    const { at } = twigs[nearest]!;
    pulls.set(nearest, plus(pulls.get(nearest) ?? [0, 0, 0], [point[0] - at[0], point[1] - at[1], point[2] - at[2]], 1 / Math.max(1e-6, closest)));
  }
  if (pulls.size === 0) return twigs;
  const grown = [...pulls].map(([parent, pull]): Twig => {
    const twig = twigs[parent]!;
    const heading = unitOf(plus(mixed(unitOf(pull), twig.heading, rules.keepsWay), [spread(dice, 1), spread(dice, 1), spread(dice, 1)], rules.strays));
    return { parent, heading, at: plus(twig.at, heading, rules.step), reached: twig.reached + rules.step };
  });
  const free = points.filter((point) => grown.every((twig) => apart(twig.at, point) > rules.spentWithin));
  return spreadThrough([...twigs, ...grown], free, left - 1, dice, rules);
}

function limbsFrom(start: number, twigs: readonly Twig[], children: readonly (readonly number[])[], loads: readonly number[], nodeOf: (index: number) => Node): readonly (readonly Node[])[] {
  const run: number[] = [start];
  const offshoots: number[] = [];
  for (let next = children[start]!; next.length > 0; next = children[run[run.length - 1]!]!) {
    const stoutest = next.reduce((best, child) => (loads[child]! > loads[best]! ? child : best));
    offshoots.push(...next.filter((child) => child !== stoutest));
    run.push(stoutest);
  }
  const from = twigs[start]!.parent;
  const limb = [...(from < 0 ? [] : [{ ...nodeOf(from), wide: nodeOf(start).wide }]), ...run.map(nodeOf)];
  return [...(limb.length > 1 ? [limb] : []), ...offshoots.flatMap((child) => limbsFrom(child, twigs, children, loads, nodeOf))];
}

export function colonised(stem: readonly Vec3[], points: readonly Vec3[], girths: { readonly stout: number; readonly fine: number }, dice: Dice, rules: ColonyRules = COLONY): readonly (readonly Node[])[] {
  const seeds = stem.map((at, index): Twig => ({ at, parent: index - 1, heading: [0, 1, 0], reached: index === 0 ? 0 : apart(at, stem[0]!) }));
  const twigs = spreadThrough(seeds, points, rules.longest, dice, rules);
  const children: number[][] = twigs.map(() => []);
  twigs.forEach((twig, index) => twig.parent >= 0 && children[twig.parent]!.push(index));
  const loads = twigs.map(() => 0);
  for (let index = twigs.length - 1; index >= 0; index--) {
    loads[index] = Math.max(1, loads[index]!);
    const { parent } = twigs[index]!;
    if (parent >= 0) loads[parent]! += loads[index]!;
  }
  const farthest = twigs.reduce((most, { reached }) => Math.max(most, reached), 0);
  const heaviest = loads[0]!;
  const nodeOf = (index: number): Node => ({ at: twigs[index]!.at, wide: girths.fine + (girths.stout - girths.fine) * (loads[index]! / heaviest) ** (1 / GROWTH_RULES.pipePower), born: twigs[index]!.reached / farthest });
  return limbsFrom(0, twigs, children, loads, nodeOf);
}

export interface RootRule {
  readonly count: Range;
  readonly spread: Range;
  readonly buried: number;
  readonly wide: number;
  readonly fine: number;
  readonly tapers: number;
  readonly winds: number;
  readonly nodes: number;
  readonly leaves: { readonly from: number; readonly to: number; readonly by: number; readonly thin: number };
  readonly forks: { readonly levels: number; readonly from: Range; readonly opens: Range; readonly keeps: number; readonly long: Range };
}

const flatAngle = (from: Vec3, to: Vec3): number => Math.atan2(to[2] - from[2], to[0] - from[0]);

function rootForks(parent: readonly Node[], left: number, side: number, rule: RootRule, dice: Dice): readonly (readonly Node[])[] {
  if (left === 0) return [];
  const { forks, buried, tapers, winds, nodes } = rule;
  const last = parent.length - 1;
  const index = Math.round(inRange(forks.from, dice) * last);
  const [from, next, tip] = [parent[index]!, parent[index + 1]!, parent[last]!];
  const angle = flatAngle(from.at, next.at) + side * inRange(forks.opens, dice);
  const reach = Math.hypot(tip.at[0] - from.at[0], tip.at[2] - from.at[2]) * inRange(forks.long, dice);
  const [bend, phase] = [spread(dice, winds), dice() * FULL_TURN];
  const child = Array.from({ length: nodes }, (_, node): Node => {
    const share = node / (nodes - 1);
    const flat = around(reach * share, angle + bend * Math.sin(share * 4 + phase) * share, 0);
    return { at: [from.at[0] + flat[0], tip.at[1] + (from.at[1] - tip.at[1]) * (1 - share) ** 1.4 - buried * share * (1 - share) * 0.5, from.at[2] + flat[2]], wide: tip.wide + (from.wide * forks.keeps - tip.wide) * (1 - share) ** tapers, born: from.born + (1 - from.born) * share };
  });
  return [child, ...rootForks(parent, left - 1, -side, rule, dice), ...rootForks(child, left - 1, -side, rule, dice)];
}

export function rootsFrom(rule: RootRule, collar: number, rises: number, dice: Dice): readonly (readonly Node[])[] {
  const { count, spread: long, buried, wide, fine, tapers, winds, nodes, leaves, forks } = rule;
  const total = Math.floor(inRange(count, dice));
  return Array.from({ length: total }, (_, root) => {
    const angle = ((root + spread(dice, 0.3)) / total) * FULL_TURN;
    const reach = inRange(long, dice) * collar;
    const [bend, phase] = [spread(dice, winds), dice() * FULL_TURN];
    const main = Array.from({ length: nodes }, (__, node): Node => {
      const share = node / (nodes - 1);
      const left = smoothstep(0, leaves.by, share);
      return {
        at: around(collar * (leaves.from + (leaves.to - leaves.from) * left) + reach * share, angle + bend * Math.sin(share * 4 + phase) * share, collar * rises * (1 - share) ** 2.6 - buried * share ** 1.6),
        wide: collar * (wide * (1 - share) ** tapers + fine) * (leaves.thin + (1 - leaves.thin) * left),
        born: share,
      };
    });
    return [main, ...rootForks(main, forks.levels, root % 2 === 0 ? 1 : -1, rule, dice)];
  }).flat();
}
