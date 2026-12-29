/** @central Finds a way the way ants do (Dorigo's ant system), for rivers and for paths alike. Every round a troop sets out from `from`. Each ant prefers steps that are cheap, that lead nearer to a goal, counted by what the rest of the way will cost and not as the crow flies, and that smell of earlier ants; whoever arrives marks its way, the cheaper the stronger, and old scent fades. The best way of all rounds is kept. The ground says what a step costs, and `Infinity` closes it, so the same ants avoid a climb as water and avoid water as walkers. The answer depends on the seed alone. */
import { createMinHeap } from '../../math/min-heap.ts';
import type { Patient } from '../../math/patience.ts';
import { diceOf } from '../sanctuary-plan.ts';

export const ANTS = { troop: 14, rounds: 16, scentPower: 1, easePower: 2.4, fades: 0.3, firstScent: 1, marks: 3, homing: 5, longest: 6, stride: 128 } as const;

export interface Troop {
  readonly troop: number;
  readonly rounds: number;
}

export interface AntGround {
  readonly places: number;
  readonly beside: (place: number) => readonly number[];
  readonly cost: (from: number, to: number) => number;
  readonly goals: readonly number[];
}

export interface AntWay {
  readonly places: readonly number[];
  readonly cost: number;
}

const FINEST = 1e-9;

function* costsToGoal({ places, beside, cost, goals }: AntGround): Patient<readonly number[]> {
  const least = Array.from({ length: places }, () => Infinity);
  const open = createMinHeap<number>();
  const reach = (place: number, spent: number): void => {
    if (spent >= least[place]!) return;
    least[place] = spent;
    open.push(place, spent);
  };
  goals.forEach((goal) => reach(goal, 0));
  const settled = new Set<number>();
  while (open.size() > 0) {
    const here = open.pop()!;
    if (settled.has(here)) continue;
    settled.add(here);
    if (settled.size % ANTS.stride === 0) yield;
    beside(here).forEach((from) => reach(from, least[here]! + cost(from, here)));
  }
  return least;
}

export function* antsFindPatiently(ground: AntGround, from: number, seed: number, { troop: ants, rounds }: Troop = ANTS): Patient<AntWay | undefined> {
  const { places, beside, cost, goals } = ground;
  const toGoal = yield* costsToGoal(ground);
  if (toGoal[from] === Infinity) return undefined;
  const ends = new Set(goals);
  const dice = diceOf(seed, from);
  const scent = new Map<number, number>();
  const known = new Map<number, readonly { readonly to: number; readonly key: number; readonly cost: number; readonly ease: number }[]>();
  const stepsFrom = (place: number) => {
    const found = known.get(place);
    if (found) return found;
    const steps = beside(place).map((to) => ({ to, key: place * places + to, cost: cost(place, to) })).filter((step) => step.cost < Infinity && toGoal[step.to]! < Infinity).map((step) => {
      const nearer = (toGoal[place]! - toGoal[step.to]!) / Math.max(step.cost, FINEST);
      return { ...step, ease: (Math.exp(ANTS.homing * Math.max(-1, Math.min(1, nearer))) / Math.max(step.cost, FINEST)) ** (ANTS.easePower / 2) };
    });
    known.set(place, steps);
    return steps;
  };
  const longest = ANTS.longest * Math.ceil(Math.sqrt(places));

  const walked = (): AntWay | undefined => {
    const way = [from];
    const seen = new Set(way);
    let spent = 0;
    while (way.length < longest) {
      const here = way.at(-1)!;
      if (ends.has(here)) return { places: way, cost: spent };
      const open = stepsFrom(here).filter(({ to }) => !seen.has(to)).map((step) => ({ ...step, pull: (scent.get(step.key) ?? ANTS.firstScent) ** ANTS.scentPower * step.ease }));
      if (open.length === 0) return undefined;
      let left = dice() * open.reduce((sum, { pull }) => sum + pull, 0);
      const chosen = open.find(({ pull }) => (left -= pull) <= 0) ?? open.at(-1)!;
      spent += chosen.cost;
      way.push(chosen.to);
      seen.add(chosen.to);
    }
    return undefined;
  };

  let best: AntWay | undefined;
  for (let round = 0; round < rounds; round++) {
    const troop: (AntWay | undefined)[] = [];
    for (let ant = 0; ant < ants; ant++) {
      troop.push(walked());
      yield;
    }
    const arrived = troop.filter((way) => way !== undefined);
    best = arrived.reduce<AntWay | undefined>((least, way) => (!least || way.cost < least.cost ? way : least), best);
    if (!best) continue;
    for (const [key, held] of scent) scent.set(key, ANTS.firstScent + (held - ANTS.firstScent) * (1 - ANTS.fades));
    for (const way of [...arrived, best]) way.places.slice(1).forEach((to, index) => {
      const key = way.places[index]! * places + to;
      scent.set(key, (scent.get(key) ?? ANTS.firstScent) + ANTS.marks * (best!.cost / way.cost) ** 2);
    });
  }
  return best;
}
