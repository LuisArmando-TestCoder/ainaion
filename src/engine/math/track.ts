/** @central Numbers that pass through given rows at given times, softly and without ever swinging past a row: the slope at each row is the gentler one of its two sides, and none where the numbers turn back. Anything that is told as a row of key moments reads what lies between them here. */
type Numbers = readonly number[];

export interface Track {
  readonly times: Numbers;
  readonly rows: readonly Numbers[];
  readonly slopes: readonly Numbers[];
}

const gentler = (one: number, two: number): number => (one * two <= 0 ? 0 : (2 * one * two) / (one + two));

export function trackThrough(times: Numbers, rows: readonly Numbers[]): Track {
  const risesInto = (row: number, column: number): number => (rows[row]![column]! - rows[row - 1]![column]!) / (times[row]! - times[row - 1]!);
  const slopeAt = (row: number, column: number): number => (row === 0 || row === rows.length - 1 ? 0 : gentler(risesInto(row, column), risesInto(row + 1, column)));
  return { times, rows, slopes: rows.map((row, index) => row.map((_, column) => slopeAt(index, column))) };
}

export function valuesAt({ times, rows, slopes }: Track, time: number): Numbers {
  const next = Math.max(1, times.findIndex((at) => at >= Math.min(time, times.at(-1)!)));
  const span = times[next]! - times[next - 1]!;
  const t = Math.max(0, (time - times[next - 1]!) / span);
  const part = Math.min(1, t);
  const [square, cube] = [part * part, part * part * part];
  const [stays, leaves, comes, arrives] = [2 * cube - 3 * square + 1, (cube - 2 * square + part) * span, 3 * square - 2 * cube, (cube - square) * span];
  return rows[next]!.map((to, column) => stays * rows[next - 1]![column]! + leaves * slopes[next - 1]![column]! + comes * to + arrives * slopes[next]![column]!);
}
