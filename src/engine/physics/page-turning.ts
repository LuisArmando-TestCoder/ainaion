/** @central One page on its way from one side of the open book to the other. The hand on whose side it lies slips from under its cover, pinches the page near its edge, carries it over the middle, lets it fall and goes back to its cover; the other hand lifts its thumb so the page can land under it. A page turned back is the same seen in a mirror. PAGE_TURNING holds when each thing happens, in shares of the whole turn. */
import { smoothstep } from '../math/smoothstep.ts';
import type { Leaf } from '../world/cave/page-bend.ts';

export const PAGE_TURNING = {
  seconds: 1.7,
  hurries: 1.7,
  reaches: [0, 0.24],
  pinches: [0.16, 0.26],
  lifts: [0.18, 0.3],
  carries: [0.27, 0.68],
  releases: [0.66, 0.74],
  falls: [0.62, 0.95],
  returns: [0.7, 1],
  liftedTo: 0.13,
  carriedTo: 0.47,
  thumbLifts: [0.5, 0.7],
  thumbRests: [0.92, 1],
} as const;

export type Way = 1 | -1;

export interface PageTurn {
  readonly way: Way;
  readonly spent: number;
}

const between = (share: number, [from, to]: readonly [number, number]): number => smoothstep(from, to, share);

export function flownBy({ way, spent }: PageTurn): number {
  const { lifts, carries, falls, liftedTo, carriedTo } = PAGE_TURNING;
  const gone = liftedTo * between(spent, lifts) + (carriedTo - liftedTo) * between(spent, carries) + (1 - carriedTo) * between(spent, falls) ** 1.5;
  return way > 0 ? gone : 1 - gone;
}

export const leafOf = (turn: PageTurn): Leaf => ({ flown: flownBy(turn), edge: turn.way > 0 ? 'leads' : 'trails' });

export interface TurningHand {
  readonly reached: number;
  readonly pinched: number;
  readonly returned: number;
  readonly thumbLifted: number;
}

export function turningHand({ spent }: PageTurn): TurningHand {
  const { reaches, pinches, releases, returns, thumbLifts, thumbRests } = PAGE_TURNING;
  return { reached: between(spent, reaches), pinched: between(spent, pinches) - between(spent, releases), returned: between(spent, returns), thumbLifted: between(spent, thumbLifts) - between(spent, thumbRests) };
}
