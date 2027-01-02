/** @central Where long work waits its turn while pictures are drawn. Whoever draws gives the bench a few milliseconds after each picture; pieces of work are done in the order they were laid down. What the one who looks needs `now` has a row of its own, and the two rows take turns, so long work that is done ahead never holds up what stands around him, nor the other way round. */
import type { Patient } from '../math/patience.ts';
import { elapsedMilliseconds } from './stopwatch.ts';

export type Row = 'now' | 'ahead';

export interface Workbench {
  readonly lay: <Result>(work: Patient<Result>, row?: Row) => Promise<Result>;
  readonly workFor: (milliseconds: number) => void;
  readonly workTurns: (turns: number) => void;
}

export function createWorkbench(now: () => number = () => performance.now()): Workbench {
  const waiting: Readonly<Record<Row, (() => boolean)[]>> = { now: [], ahead: [] };
  let last: Row = 'ahead';
  const nextRow = (): Row | undefined => {
    const other = last === 'now' ? 'ahead' : 'now';
    return [other, last].find((row): row is Row => waiting[row as Row].length > 0);
  };
  const workWhile = (hasTime: () => boolean): void => {
    for (let row = nextRow(); row; row = nextRow()) {
      last = row;
      const isFinished = waiting[row][0]!();
      if (isFinished) {
        waiting[row].shift();
        return;
      }
      if (!hasTime()) return;
    }
  };
  return {
    lay: (work, row = 'ahead') =>
      new Promise((resolve, reject) => {
        waiting[row].push(() => {
          try {
            const { done, value } = work.next();
            if (done) resolve(value);
            return done === true;
          } catch (error) {
            reject(error);
            return true;
          }
        });
      }),
    workFor: (milliseconds) => {
      const until = now() + milliseconds;
      workWhile(() => now() < until);
    },
    workTurns: (turns) => {
      let left = turns;
      workWhile(() => (left -= 1) > 0);
    },
  };
}

export function* timed<Result>(timings: Record<string, number>, label: string, work: Patient<Result>): Patient<Result> {
  let spent = 0;
  for (;;) {
    let step: IteratorResult<undefined, Result> | undefined;
    spent += elapsedMilliseconds(() => {
      step = work.next();
    });
    timings[label] = Math.round(spent);
    if (step!.done) return step!.value;
    yield;
  }
}
