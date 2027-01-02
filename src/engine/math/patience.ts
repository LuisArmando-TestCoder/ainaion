/** @central Long work that can be put down and picked up again. A patient function yields wherever a pause does no harm, so whoever drives it decides how much is done between two pictures. `hurried` does all of it at once and gives the very same result. Work that can only go on once an answer comes, say from a thread, is `Awaiting` and yields `WAITS`, so nobody spends time on it until the next picture. */
export const WAITS = 'waits';

export type Patient<Result> = Generator<undefined, Result, undefined>;
export type Awaiting<Result> = Generator<undefined | typeof WAITS, Result, undefined>;

export function hurried<Result>(work: Awaiting<Result>): Result {
  let step = work.next();
  while (!step.done) {
    if (step.value === WAITS) throw new Error('Work that waits for an answer cannot be hurried');
    step = work.next();
  }
  return step.value;
}

export function* atOnce<Result>(work: () => Result): Patient<Result> {
  yield;
  return work();
}

export function* inTurns(...works: readonly Awaiting<unknown>[]): Awaiting<void> {
  for (let left = works; left.length > 0; ) {
    const unfinished: Awaiting<unknown>[] = [];
    let isMoving = false;
    for (const work of left) {
      const { done, value } = work.next();
      if (done) continue;
      unfinished.push(work);
      if (value === WAITS) continue;
      isMoving = true;
      yield;
    }
    if (unfinished.length > 0 && !isMoving) yield WAITS;
    left = unfinished;
  }
}

const USUAL_STRIDE = 256;

export function* mappedPatiently<Item, Result>(items: readonly Item[], map: (item: Item, index: number) => Result, stride = USUAL_STRIDE): Patient<Result[]> {
  const mapped: Result[] = [];
  for (const [index, item] of items.entries()) {
    mapped.push(map(item, index));
    if (index % stride === stride - 1) yield;
  }
  return mapped;
}
