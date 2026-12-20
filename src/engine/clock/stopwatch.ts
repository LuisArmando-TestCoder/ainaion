export function measure<T>(timings: Record<string, number>, label: string, work: () => T): T {
  const started = performance.now();
  const result = work();
  timings[label] = Math.round(performance.now() - started);
  return result;
}
