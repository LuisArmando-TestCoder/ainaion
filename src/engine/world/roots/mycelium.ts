/** @central The net that the rift is woven of. It grows as a mycelium does: food lies scattered in the gorge, thickest along its walls, and every thread bends toward the food nearest to it, forks where food pulls two ways, and eats what it reaches. It grows twice by the same rule. First come the strands, giant filaments that set out from the old paths and are never steeper than a foot can climb, so each one is a path itself and leads on from a path. Then come the hyphae, thin and free to climb, which set out from paths and strands alike and fill the gorge between them. A thread is as thick as all that it feeds, by the rule that holds for veins and branches, so it begins stout and ends as a filament. Last, loose ends fuse with a neighbour, which makes a net of the tree. */
import { diceOf } from '../sanctuary-plan.ts';
import { intoWall } from './gorge.ts';
import type { Root, RootKind, RootPoint, Spot } from './root-plan.ts';

interface Growth {
  readonly kind: RootKind;
  readonly salt: number;
  readonly food: number;
  readonly inAir: number;
  readonly smells: number;
  readonly eats: number;
  readonly step: number;
  readonly rounds: number;
  readonly keepsOn: number;
  readonly steepest: number;
  readonly startsEvery: number;
  readonly girth: { readonly tip: number; readonly gathers: number; readonly most: number };
  readonly fuses: { readonly within: number; readonly kin: number };
  readonly lawn: number | undefined;
}

export const MYCELIUM = {
  seed: 23,
  land: { across: 215, along: [28, 520], down: -128, up: 120, inWall: 6, airMetres: 26, overFloor: 4 },
  clearOf: { rift: 30, aside: 7, head: [1.2, 10], pass: 40 },
  rounded: 2,
  meets: 4,
  bends: 0.6,
  strands: { kind: 'strand', salt: 11, food: 150, inAir: 0.6, smells: 150, eats: 20, step: 7, rounds: 90, keepsOn: 0.9, steepest: 0.36, startsEvery: 9, girth: { tip: 2.5, gathers: 2.6, most: 5.6 }, fuses: { within: 34, kin: 12 }, lawn: 0.34 },
  hyphae: { kind: 'hypha', salt: 3, food: 1300, inAir: 0.3, smells: 95, eats: 13, step: 6, rounds: 140, keepsOn: 0.75, steepest: 2.5, startsEvery: 5, girth: { tip: 0.75, gathers: 2.05, most: 3.4 }, fuses: { within: 30, kin: 9 }, lawn: undefined },
} as const satisfies Record<string, unknown> & { readonly strands: Growth; readonly hyphae: Growth };

interface Node {
  readonly at: Spot;
  readonly parent: number;
  readonly heading: Spot;
  readonly top: number;
}

type Land = (x: number, z: number) => number;

const M = MYCELIUM;
const apart = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const along = (a: Spot, way: Spot, metres: number): Spot => [a[0] + way[0] * metres, a[1] + way[1] * metres, a[2] + way[2] * metres];
const straightened = ([x, y, z]: Spot): Spot => {
  const metres = Math.hypot(x, y, z) || 1;
  return [x / metres, y / metres, z / metres];
};
const noSteeper = ([x, y, z]: Spot, steepest: number): Spot => {
  const most = steepest * Math.hypot(x, z);
  return straightened([x, Math.max(-most, Math.min(most, y)), z]);
};

function foodFor({ salt, food: count, inAir }: Growth, floorUnder: Land): Spot[] {
  const dice = diceOf(M.seed, salt);
  const { across, along: [near, far], down, up, inWall, airMetres, overFloor } = M.land;
  const food: Spot[] = [];
  while (food.length < count) {
    const at: Spot = [(2 * dice() - 1) * across, down + (up - down) * dice(), near + (far - near) * dice()];
    const depth = intoWall(...at);
    const share = inAir + (1 - inAir) * Math.exp(Math.min(0, depth) / airMetres);
    if (dice() < share && depth < inWall && at[1] > floorUnder(at[0], at[2]) + overFloor) food.push(at);
  }
  return food;
}

const topOf = ({ at, girth }: RootPoint, lawn: number | undefined): number => at[1] + girth * (lawn ?? 1);

function startsOn(paths: readonly Root[], every: number): Node[] {
  return paths.flatMap(({ points, lawn }) => points.filter((_, index) => index % every === every - 1).map((point): Node => ({ at: point.at, parent: -1, heading: [0, 0, 0], top: topOf(point, lawn) })));
}

function hangsOver(paths: readonly Root[]): (at: Spot) => boolean {
  const { aside, head: [low, high] } = M.clearOf;
  const walked = paths.flatMap(({ points, lawn }) => points.map((point) => ({ at: point.at, top: topOf(point, lawn) })));
  return ([x, y, z]) => walked.some(({ at, top }) => y - top > low && y - top < high && Math.hypot(at[0] - x, at[2] - z) < aside);
}

function clearLand(paths: readonly Root[], floorUnder: Land, end: Spot): (at: Spot) => boolean {
  const isInTheWay = hangsOver(paths);
  return (at) => Math.hypot(at[0], at[2]) > M.clearOf.rift && Math.hypot(at[0] - end[0], at[2] - end[2]) > M.clearOf.pass && at[1] > floorUnder(at[0], at[2]) && intoWall(...at) < M.land.inWall && !isInTheWay(at);
}

function grown(growth: Growth, paths: readonly Root[], floorUnder: Land, isClear: (at: Spot) => boolean): Node[] {
  const food = foodFor(growth, floorUnder);
  const nodes = startsOn(paths, growth.startsEvery);
  const nearest = food.map(() => ({ node: -1, metres: Infinity }));
  const isEaten = food.map(() => false);
  const smell = (from: number): void => food.forEach((at, index) => {
    if (isEaten[index]) return;
    const known = nearest[index]!;
    for (let node = from; node < nodes.length; node++) {
      const metres = apart(nodes[node]!.at, at);
      if (metres < known.metres) Object.assign(known, { node, metres });
    }
    if (known.metres < growth.eats) isEaten[index] = true;
  });
  smell(0);
  for (let round = 0; round < growth.rounds; round++) {
    const pulls = new Map<number, Spot>();
    food.forEach((at, index) => {
      const { node, metres } = nearest[index]!;
      if (isEaten[index] || metres > growth.smells) return;
      const from = nodes[node]!.at;
      const pull = straightened([at[0] - from[0], at[1] - from[1], at[2] - from[2]]);
      pulls.set(node, along(pull, pulls.get(node) ?? [0, 0, 0], 1));
    });
    const from = nodes.length;
    for (const [parent, pull] of pulls) {
      const { at, heading } = nodes[parent]!;
      const way = noSteeper(along(straightened(pull), heading, growth.keepsOn), growth.steepest);
      const next = along(at, way, growth.step);
      if (isClear(next) && !nodes.some((other) => apart(other.at, next) < growth.step * 0.6)) nodes.push({ at: next, parent, heading: way, top: NaN });
    }
    if (nodes.length === from) break;
    smell(from);
  }
  return nodes;
}

interface Tree {
  readonly nodes: readonly Node[];
  readonly girths: readonly number[];
  readonly heirs: readonly number[];
}

function thickened(nodes: readonly Node[], { tip, gathers, most }: Growth['girth']): Tree {
  const fed = nodes.map(() => 0);
  const heirs = nodes.map(() => -1);
  for (let node = nodes.length - 1; node >= 0; node--) {
    if (fed[node] === 0) fed[node] = tip ** gathers;
    const { parent } = nodes[node]!;
    if (parent < 0) continue;
    if (heirs[parent] === -1 || fed[node]! > fed[heirs[parent]!]!) heirs[parent] = node;
    fed[parent]! += fed[node]!;
  }
  return { nodes, heirs, girths: fed.map((all) => Math.min(most, all ** (1 / gathers))) };
}

const between = (a: RootPoint, b: RootPoint, share: number): RootPoint => ({ at: [0, 1, 2].map((axis) => a.at[axis]! + (b.at[axis]! - a.at[axis]!) * share) as unknown as Spot, girth: a.girth + (b.girth - a.girth) * share });

function rounded(points: readonly RootPoint[], times: number = M.rounded): readonly RootPoint[] {
  if (times === 0 || points.length < 3) return points;
  const cut = points.slice(1).flatMap((point, index) => [between(points[index]!, point, 0.25), between(points[index]!, point, 0.75)]);
  return rounded([points[0]!, ...cut.slice(1, -1), points.at(-1)!], times - 1);
}

function setLevelWith(top: number, points: readonly RootPoint[], lawn: number | undefined): readonly RootPoint[] {
  if (lawn === undefined) return points;
  const lifts = top - topOf(points[0]!, lawn);
  return points.map(({ at: [x, y, z], girth }, index) => ({ at: [x, y + lifts * Math.max(0, 1 - index / M.meets), z], girth }));
}

function chained({ nodes, heirs, girths }: Tree, { kind, lawn }: Growth): Root[] {
  const topAt = (node: number): number => (nodes[node]!.parent < 0 ? nodes[node]!.top : topOf({ at: nodes[node]!.at, girth: girths[node]! }, lawn));
  return nodes.flatMap(({ parent }, first): readonly Root[] => {
    if (parent < 0 || (heirs[parent] === first && nodes[parent]!.parent >= 0)) return [];
    const points: RootPoint[] = [{ at: nodes[parent]!.at, girth: girths[first]! }];
    for (let node = first; node >= 0; node = heirs[node]!) points.push({ at: nodes[node]!.at, girth: girths[node]! });
    return [{ kind, lawn, points: rounded(setLevelWith(topAt(parent), points, lawn)) }];
  });
}

function fused({ nodes, heirs, girths }: Tree, { kind, lawn, steepest, fuses: { within, kin } }: Growth, isClear: (at: Spot) => boolean): Root[] {
  const eldersOf = (node: number): readonly number[] => {
    const elders: number[] = [];
    for (let at = node; elders.length < kin && at >= 0; at = nodes[at]!.parent) elders.push(at);
    return elders;
  };
  return heirs.flatMap((heir, tip): Root[] => {
    if (heir !== -1 || nodes[tip]!.parent < 0) return [];
    const { at, heading } = nodes[tip]!;
    const elders = new Set(eldersOf(tip));
    let [closest, metres] = [-1, within];
    nodes.forEach((other, index) => {
      const away = apart(other.at, at);
      const isReached = Math.abs(other.at[1] - at[1]) <= steepest * Math.hypot(other.at[0] - at[0], other.at[2] - at[2]);
      if (index !== tip && away < metres && isReached && !eldersOf(index).some((elder) => elders.has(elder))) [closest, metres] = [index, away];
    });
    if (closest < 0) return [];
    const girth = girths[tip]!;
    const end = { at: nodes[closest]!.at, girth };
    const bend = { at: between({ at: along(at, heading, metres * M.bends), girth }, end, 0.5).at, girth };
    if (![0.25, 0.5, 0.75].every((share) => isClear(between({ at, girth }, end, share).at))) return [];
    return [{ kind, lawn, points: rounded([{ at, girth }, bend, end]) }];
  });
}

function woven(growth: Growth, paths: readonly Root[], floorUnder: Land, end: Spot): readonly Root[] {
  const isClear = clearLand(paths, floorUnder, end);
  const tree = thickened(grown(growth, paths, floorUnder, isClear), growth.girth);
  return [...chained(tree, growth), ...fused(tree, growth, isClear)];
}

export function growMycelium(paths: readonly Root[], floorUnder: Land, end: Spot): readonly Root[] {
  const strands = woven(M.strands, paths, floorUnder, end);
  return [...strands, ...woven(M.hyphae, [...paths, ...strands], floorUnder, end)];
}
