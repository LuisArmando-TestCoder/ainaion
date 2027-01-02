/** @central Where long work waits its turn while pictures are drawn. Whoever draws gives the bench a few milliseconds after each picture; pieces of work are done in the order they were laid down. What the one who looks needs `now` has a row of its own, and the two rows take turns, so long work that is done ahead never holds up what stands around him, nor the other way round. Work that waits for an answer is passed over until the next picture, and whatever was laid behind it goes on. */
import { type Awaiting, WAITS } from '../math/patience.ts';
import { elapsedMilliseconds } from './stopwatch.ts';

export type Row = 'now' | 'ahead';

export interface Workbench {
  readonly lay: <Result>(work: Awaiting<Result>, row?: Row) => Promise<Result>;
  readonly workFor: (milliseconds: number) => void;
  readonly workTurns: (turns: number) => void;
}

type Went = 'on' | 'waits' | 'done';
type Work = () => Went;

export function createWorkbench(now: () => number = () => performance.now()): Workbench {
  const laid: Readonly<Record<Row, Work[]>> = { now: [], ahead: [] };
  let last: Row = 'ahead';
  const workWhile = (hasTime: () => boolean): void => {
    const waiting = new Set<Work>();
    const nextIn = (row: Row): Work | undefined => laid[row].find((work) => !waiting.has(work));
    const nextRow = (): Row | undefined => {
      const other = last === 'now' ? 'ahead' : 'now';
      return [other, last].find((row): row is Row => nextIn(row as Row) !== undefined);
    };
    for (let row = nextRow(); row; row = nextRow()) {
      last = row;
      const work = nextIn(row)!;
      const went = work();
      if (went === 'done') {
        laid[row].splice(laid[row].indexOf(work), 1);
        return;
      }
      if (went === 'waits') waiting.add(work);
      if (!hasTime()) return;
    }
  };
  return {
    lay: (work, row = 'ahead') =>
      new Promise((resolve, reject) => {
        laid[row].push(() => {
          try {
            const { done, value } = work.next();
            if (!done) return value === WAITS ? 'waits' : 'on';
            resolve(value);
          } catch (error) {
            reject(error);
          }
          return 'done';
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

export function* timed<Result>(timings: Record<string, number>, label: string, work: Awaiting<Result>): Awaiting<Result> {
  let spent = 0;
  for (;;) {
    let step: ReturnType<typeof work.next> | undefined;
    spent += elapsedMilliseconds(() => {
      step = work.next();
    });
    timings[label] = Math.round(spent);
    if (step!.done) return step!.value;
    yield step!.value;
  }
}
