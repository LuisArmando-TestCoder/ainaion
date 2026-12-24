/** @central Where long work waits its turn while pictures are drawn. Whoever draws gives the bench a few milliseconds after each picture; pieces of work are done in the order they were laid down. */
import type { Patient } from '../math/patience.ts';
import { elapsedMilliseconds } from './stopwatch.ts';

export interface Workbench {
  readonly lay: <Result>(work: Patient<Result>) => Promise<Result>;
  readonly workFor: (milliseconds: number) => void;
}

export function createWorkbench(now: () => number = () => performance.now()): Workbench {
  const waiting: (() => boolean)[] = [];
  return {
    lay: (work) =>
      new Promise((resolve, reject) => {
        waiting.push(() => {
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
      while (waiting.length > 0) {
        const isFinished = waiting[0]!();
        if (isFinished) {
          waiting.shift();
          return;
        }
        if (now() >= until) return;
      }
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
