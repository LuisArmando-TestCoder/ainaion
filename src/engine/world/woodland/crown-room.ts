/** @central Crowns that never touch, which foresters call crown shyness. Every crown is a star of sectors that all grow a little at each turn, the tallest tree first. A sector stops where it would enter a neighbour, and then loses a share of its reach, as twigs do that beat against each other in the wind. The winding gaps of sky come out by themselves. The scheme follows the occupancy and abrasion model of "Growing a Stand, Not a Tree" (arXiv 2608.28692), whose fit to a Costa Rican oak forest gave the die-back of 0.16. */
import { FULL_TURN } from '../turns.ts';
import type { Flat } from './stream.ts';

export const CROWN_ROOM = { sectors: 24, turns: 48, diesBack: 0.16, between: [0.25, 0.5, 0.75] } as const;

export interface CrownSeed {
  readonly at: Flat;
  readonly tall: number;
  readonly core: number;
  readonly reach: (angle: number) => number;
}

export interface Crown {
  readonly at: Flat;
  readonly reachTo: (angle: number) => number;
  readonly holds: (x: number, z: number) => boolean;
}

const { sectors, turns, diesBack, between } = CROWN_ROOM;
const angleOf = (sector: number): number => (sector / sectors) * FULL_TURN;
const wrapped = (sector: number): number => ((sector % sectors) + sectors) % sectors;

function rimAt(reach: ArrayLike<number>, angle: number): number {
  const place = wrapped((angle / FULL_TURN) * sectors);
  const low = Math.floor(place) % sectors;
  const [a, b] = [reach[low]!, reach[(low + 1) % sectors]!];
  const [part, whole] = [(place - Math.floor(place)) * (FULL_TURN / sectors), FULL_TURN / sectors];
  return (a * b * Math.sin(whole)) / Math.max(a * Math.sin(part) + b * Math.sin(whole - part), 1e-6);
}

const isWithin = ([x, z]: Flat, reach: ArrayLike<number>, [px, pz]: Flat): boolean => Math.hypot(px - x, pz - z) < rimAt(reach, Math.atan2(pz - z, px - x));

function edgeOf([x, z]: Flat, reach: ArrayLike<number>, sector: number, tip: number): readonly Flat[] {
  const at = (which: number, far: number): Flat => [x + Math.cos(angleOf(which)) * far, z + Math.sin(angleOf(which)) * far];
  const point = at(sector, tip);
  return [point, ...[-1, 1].flatMap((side) => {
    const next = at(sector + side, reach[wrapped(sector + side)]!);
    return between.map((share): Flat => [point[0] + (next[0] - point[0]) * share, point[1] + (next[1] - point[1]) * share]);
  })];
}

export function crownsThatKeepApart(seeds: readonly CrownSeed[]): readonly Crown[] {
  const grown = seeds.map(({ core }) => new Float64Array(sectors).fill(core));
  const stopped = seeds.map(() => new Uint8Array(sectors));
  const wanted = seeds.map(({ reach }) => Array.from({ length: sectors }, (_, sector) => reach(angleOf(sector))));
  const furthest = wanted.map((reaches) => Math.max(...reaches));
  const neighbours = seeds.map(({ at }, tree) => seeds.flatMap((other, index) => (index !== tree && Math.hypot(at[0] - other.at[0], at[1] - other.at[1]) < furthest[tree]! + furthest[index]! ? [index] : [])));
  const tallestFirst = seeds.map((_, tree) => tree).sort((one, other) => seeds[other]!.tall - seeds[one]!.tall);
  const enters = (tree: number, sector: number, tip: number): boolean => {
    const edge = edgeOf(seeds[tree]!.at, grown[tree]!, sector, tip);
    const trial = grown[tree]!.slice();
    trial[sector] = tip;
    return neighbours[tree]!.some((other) => edge.some((point) => isWithin(seeds[other]!.at, grown[other]!, point)) || Array.from({ length: sectors }, (_, facing): Flat => {
      const far = grown[other]![facing]!;
      return [seeds[other]!.at[0] + Math.cos(angleOf(facing)) * far, seeds[other]!.at[1] + Math.sin(angleOf(facing)) * far];
    }).some((point) => isWithin(seeds[tree]!.at, trial, point)));
  };
  for (let turn = 1; turn <= turns; turn++) for (const tree of tallestFirst) for (let sector = 0; sector < sectors; sector++) {
    if (stopped[tree]![sector]) continue;
    const { core } = seeds[tree]!;
    const tip = core + ((wanted[tree]![sector]! - core) * turn) / turns;
    if (tip > core && enters(tree, sector, tip)) stopped[tree]![sector] = 1;
    else grown[tree]![sector] = Math.max(core, tip);
  }
  const worn = grown.map((reaches, tree) => reaches.map((far, sector) => (stopped[tree]![sector] ? Math.max(seeds[tree]!.core * (1 - diesBack), far * (1 - diesBack)) : far)));
  return seeds.map(({ at }, tree) => ({ at, reachTo: (angle) => rimAt(worn[tree]!, angle), holds: (x, z) => isWithin(at, worn[tree]!, [x, z]) }));
}
