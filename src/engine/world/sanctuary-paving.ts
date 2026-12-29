/** @central The paving of a sanctuary's floor: rows of pavers laid in rings, some left out for a bed. The stone (mesh/sanctuary/stone.ts) paints turf where a paver is left out and the lawn (mesh/sanctuary/lawn.ts) sows there, both from these same rows, so no painted bed is ever bald. */
import { diceOf } from './dice.ts';
import { growsAt, isOpenFloor, SANCTUARY, type SanctuaryPlan } from './sanctuary-plan.ts';
import { FULL_TURN } from './turns.ts';

const PAVER = { heart: { deep: 0.56, long: 0.86 }, halls: { deep: 1.05, long: 1.6 } } as const;
const PAVING_SALT = 27;

export interface PaverRow {
  readonly inner: number;
  readonly outer: number;
  readonly count: number;
  readonly shift: number;
  readonly isBed: (index: number) => boolean;
}

export type PavedRing = readonly PaverRow[];

export const turnOf = ({ count, shift }: Pick<PaverRow, 'count' | 'shift'>, index: number): number => ((index + shift) / count) * FULL_TURN;

function remembered(answer: (index: number) => boolean): (index: number) => boolean {
  const known = new Map<number, boolean>();
  return (index) => {
    const before = known.get(index);
    if (before !== undefined) return before;
    const now = answer(index);
    known.set(index, now);
    return now;
  };
}

export function pavingOf(plan: SanctuaryPlan): readonly PavedRing[] {
  const dice = diceOf(plan.seed, PAVING_SALT);
  const ring = (start: number, end: number, { deep, long }: { readonly deep: number; readonly long: number }): PavedRing => {
    const rows = Math.round((end - start) / deep);
    const edge = (row: number): number => start + (row / rows) * (end - start);
    return Array.from({ length: rows }, (_, row) => {
      const [inner, outer] = [edge(row), edge(row + 1)];
      const middle = (inner + outer) / 2;
      const laid = { inner, outer, count: Math.max(6, Math.round((FULL_TURN * middle) / long)), shift: dice() };
      return { ...laid, isBed: remembered((index) => growsAt(plan, middle, turnOf(laid, index + 0.5), 0)) };
    });
  };
  return [
    ring(0, SANCTUARY.heartRadius, PAVER.heart),
    ...plan.halls.map((hall, index) => ring(hall.inner, index === plan.halls.length - 1 ? plan.floorRadius : hall.outer, PAVER.halls)),
  ];
}

export function bedLiesAt(plan: SanctuaryPlan, rows: readonly PaverRow[], radius: number, angle: number): boolean {
  const row = rows.find(({ inner, outer }) => radius >= inner && radius < outer);
  if (!row) return false;
  const index = Math.floor((angle / FULL_TURN) * row.count - row.shift);
  return row.isBed(((index % row.count) + row.count) % row.count) && isOpenFloor(plan, radius, angle, 0);
}
