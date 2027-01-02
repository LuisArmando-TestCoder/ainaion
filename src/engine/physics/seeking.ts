/** @central How anything that lives looks for something while the world goes on, such as the hoverboard for a way home or a walker for a way to a seat. A search is a patient function (math/patience.ts), and `soughtOn` takes it only SEEKING.turns further in each step, so no search can hold a step up however large the place is. A first look at something new may go SEEKING.firstTurns at once, so what is plain to reach is known at once. One search is finished before the next begins, its answer is handed over once, and whoever finds nothing waits before it looks again, longer after every miss. Whoever seeks keeps the last answer meanwhile. */
import type { Patient } from '../math/patience.ts';

export const SEEKING = { turns: 5, firstTurns: 60, rests: { first: 0.5, grows: 2, most: 4 } } as const;

export interface Search<Found> {
  readonly work: Patient<Found | null> | null;
  readonly misses: number;
  readonly rests: number;
}

export interface Sought<Found> {
  readonly search: Search<Found>;
  readonly found: Found | null;
}

export const NO_SEARCH: Search<never> = { work: null, misses: 0, rests: 0 };

const restsAfter = (misses: number): number => Math.min(SEEKING.rests.most, SEEKING.rests.first * SEEKING.rests.grows ** (misses - 1));

export function furthered<Found>(work: Patient<Found>, turns: number = SEEKING.turns): IteratorResult<undefined, Found> {
  let step = work.next();
  for (let turn = 1; turn < turns && !step.done; turn++) step = work.next();
  return step;
}

export function soughtOn<Found>(search: Search<Found>, isWanted: boolean, begin: () => Patient<Found | null>, seconds: number): Sought<Found> {
  const rests = Math.max(0, search.rests - seconds);
  const work = search.work ?? (isWanted && rests === 0 ? begin() : null);
  const step = work && furthered(work);
  if (!step?.done) return { search: { ...search, work, rests }, found: null };
  const misses = search.misses + 1;
  return step.value === null ? { search: { work: null, misses, rests: restsAfter(misses) }, found: null } : { search: NO_SEARCH, found: step.value };
}
