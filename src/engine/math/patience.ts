/** @central Long work that can be put down and picked up again. A patient function yields wherever a pause does no harm, so whoever drives it decides how much is done between two pictures. `hurried` does all of it at once and gives the very same result. */
export type Patient<Result> = Generator<undefined, Result, undefined>;

export function hurried<Result>(work: Patient<Result>): Result {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

export function* atOnce<Result>(work: () => Result): Patient<Result> {
  yield;
  return work();
}

export function* inTurns(...works: readonly Patient<unknown>[]): Patient<void> {
  for (let left = works; left.length > 0; ) {
    const unfinished: Patient<unknown>[] = [];
    for (const work of left) {
      if (work.next().done) continue;
      unfinished.push(work);
      yield;
    }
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
