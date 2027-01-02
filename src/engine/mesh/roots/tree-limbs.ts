/** @central The limbs of a jungle giant. One rule makes them all: a limb leaves the wood it grows from with a thick collar, wanders, tends to its own level, thins all the way to a tip, and lets thinner limbs go at alternate sides. The trunk itself goes on into the crown the same way, so it never ends in a cut. Leaves grow only where there is a twig to carry them. */
import { add, anyPerpendicular, cross, normalize, rotateAround, scale, type Vec3 } from '../../math/vec3.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import type { TreePlan } from '../../world/roots/jungle-trees.ts';
import type { GivesAlong } from '../../mappings/swaying/index.ts';
import { degrees, roundedLine } from '../curve.ts';
import { between, type Body, roundAt } from './plant-body.ts';
import { GIANT_SEEN, laidFor, type TreeDetail, type Trunk } from './tree-trunk.ts';

export interface Limb {
  readonly points: readonly Vec3[];
  readonly girths: readonly number[];
  readonly order: number;
}

export const LIMBS = { steps: [13, 7, 4], collar: 1.55, thins: 0.9, children: [5, 4], ofLeader: 16, parts: [0.62, 1.05], shorter: 0.52, thinner: 0.62, lifts: 0.3, tip: 0.035, leavesFromOrder: 1, leaderFrom: 2.5, rounds: 7 } as const;

const UP: Vec3 = [0, 1, 0];

export function growLimbs({ recipe, seed, leanTurn }: TreePlan, { spineAt, girthAt }: Trunk): readonly Limb[] {
  const { limbs: { count, from, long, rises, levels, twists, thick, tapers }, forks, tall } = recipe;
  const dice = diceOf(seed, 2);
  const limbs: Limb[] = [];
  const limb = (start: Vec3, toward: Vec3, metres: number, girth: number, order: number): void => {
    const steps = LIMBS.steps[order]!;
    const points: Vec3[] = [start];
    const girths: number[] = [girth * LIMBS.collar];
    let way = normalize(toward);
    let at = start;
    const ways: Vec3[] = [way];
    for (let step = 1; step <= steps; step++) {
      const share = step / steps;
      at = add(at, scale(way, metres / steps));
      points.push(at);
      girths.push(Math.max(LIMBS.tip, girth * (1 - LIMBS.thins * share ** 0.85) * (1 + 0.32 * Math.exp(-share * 9))));
      const stray: Vec3 = [dice() - 0.5, (dice() - 0.5) * 0.7, dice() - 0.5];
      way = normalize(add(add(way, scale(stray, twists * 2)), [0, (levels - way[1]) * 0.24, 0]));
      ways.push(way);
    }
    limbs.push({ ...roundedLine({ points, girths }, LIMBS.rounds), order });
    if (order === 2) return;
    const children = limbs.length === 1 ? LIMBS.ofLeader : LIMBS.children[order]!;
    const roll = dice() * 2 * Math.PI;
    for (let child = 0; child < children; child++) {
      const share = 0.34 + (0.62 * (child + 0.35 * dice())) / children;
      const piece = Math.min(steps - 1, Math.floor(share * steps));
      const along = ways[piece]!;
      const flat = normalize(cross(along, UP));
      const aside = child % 2 === 0 ? flat : scale(flat, -1);
      const turned = rotateAround(along, normalize(cross(along, add(aside, [0, LIMBS.lifts + 0.5 * Math.sin(roll + child * 2.4), 0]))), between(LIMBS.parts, dice()));
      limb(points[piece]!, turned, metres * LIMBS.shorter * (1.25 - 0.55 * share), girths[piece]! * LIMBS.thinner, order + 1);
    }
  };
  const top = spineAt(forks - LIMBS.leaderFrom);
  const leader = normalize(add(roundAt(leanTurn, 0.22, 1), anyPerpendicular([dice(), 0.3, dice()])[0] > 0 ? [0.1, 0, 0] : [0, 0, 0.1]));
  limb(top, leader, tall - forks + LIMBS.leaderFrom, girthAt(forks) * 0.94 / (1 + 0.32), 0);
  for (let index = 0; index < count; index++) {
    const share = from + (0.99 - from) * ((index + 0.5 * dice()) / count);
    const y = share * forks;
    const reach = between(long, dice());
    const outward = roundAt(index * 2.39996 + leanTurn + 1.1 * dice(), 1, between(rises, dice()));
    limb(spineAt(y), outward, reach * (1.1 - tapers * ((share - from) / (1 - from))), girthAt(y) * between(thick, (reach - long[0]) / (long[1] - long[0])), 0);
  }
  return limbs;
}

const SIDES: Readonly<Record<TreeDetail, readonly number[]>> = { whole: [8, 4, 3], spare: [4, 3, 0], far: [3, 3, 0], distant: [3, 0, 0], speck: [3, 0, 0] };

const SPECK_LIMBS = 6;
const USUAL = 0.3;

const MOST_TURN: Readonly<Record<TreeDetail, readonly number[]>> = { whole: [8, 13, 20].map(degrees), spare: [14, 30, 0].map(degrees), far: [30, 180, 0].map(degrees), distant: [180, 0, 0].map(degrees), speck: [180, 0, 0].map(degrees) };

export function coverLimbs(body: Body, limbs: readonly Limb[], detail: TreeDetail, alongOf: (limb: Limb) => GivesAlong = () => () => 0): void {
  const shown = detail === 'speck' ? limbs.filter(({ order }) => order === 0).slice(0, SPECK_LIMBS) : limbs;
  for (const limb of shown) {
    const { points, girths, order } = limb;
    const gives = alongOf(limb);
    const plainly = SIDES[detail][order]!;
    if (plainly === 0) continue;
    const { sides, longest } = laidFor('arm', girths[Math.floor(girths.length * USUAL)]!, detail, plainly, GIANT_SEEN.boughs);
    body.tube(points, girths, sides, (share) => ({ matter: 'bark', gives: gives(share), shade: order === 0 ? 0.92 - 0.2 * Math.sin(Math.min(1, share * 2.2) * Math.PI) : 0.78 }), MOST_TURN[detail][order], longest);
  }
}

export const isTwig = ({ order }: Limb): boolean => order >= LIMBS.leavesFromOrder;
