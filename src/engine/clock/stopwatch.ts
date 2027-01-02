export function measure<T>(timings: Record<string, number>, label: string, work: () => T): T {
  const started = performance.now();
  const result = work();
  timings[label] = Math.round(performance.now() - started);
  return result;
}

export function elapsedMilliseconds(work: () => void): number {
  const started = performance.now();
  work();
  return performance.now() - started;
}

export async function settledMilliseconds(work: () => void, settled: () => Promise<unknown>): Promise<number> {
  const started = performance.now();
  work();
  await settled();
  return performance.now() - started;
}

export const wallClockSeconds = (): number => Date.now() / 1000;
export const millisecondsNow = (): number => performance.now();
