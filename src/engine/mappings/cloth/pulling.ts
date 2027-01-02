/** @central How threads and folds act on the points of a cloth, and the one place where that is worked out: the garments, the pages of the book and the cloths of the temple all pull with these. Each pass goes once over all threads or folds and moves the points at once, which is position-based dynamics with compliance; taken in many small steps it is as stiff as it is told to be whatever the step. `light` is one over the weight of a point, nought for a point that is held. `gives` is how far a thread yields when drawn longer and `buckles` when pushed together. `lag` is for how many steps a movement is remembered by the damping. */
export interface Threads {
  readonly a: Int32Array;
  readonly b: Int32Array;
  readonly long: Float64Array;
  readonly gives: Float64Array;
  readonly buckles: Float64Array;
}

export interface Folds {
  readonly a: Int32Array;
  readonly b: Int32Array;
  readonly c: Int32Array;
  readonly gives: Float64Array;
}

export interface Damped {
  readonly before: Float64Array;
  readonly lag: number;
}

export type ThreadLine = readonly [a: number, b: number, long: number, gives: number, buckles: number];
export type FoldLine = readonly [a: number, b: number, c: number, gives: number];

export function threadsFrom(lines: readonly ThreadLine[]): Threads {
  return { a: Int32Array.from(lines, ([a]) => a), b: Int32Array.from(lines, ([, b]) => b), long: Float64Array.from(lines, ([, , long]) => long), gives: Float64Array.from(lines, ([, , , gives]) => gives), buckles: Float64Array.from(lines, ([, , , , buckles]) => buckles) };
}

export function foldsFrom(lines: readonly FoldLine[]): Folds {
  return { a: Int32Array.from(lines, ([a]) => a), b: Int32Array.from(lines, ([, b]) => b), c: Int32Array.from(lines, ([, , c]) => c), gives: Float64Array.from(lines, ([, , , gives]) => gives) };
}

export function pullThreads(at: Float64Array, light: Float64Array, { a, b, long, gives, buckles }: Threads, perSquare: number, damped?: Damped): void {
  const lag = damped?.lag ?? 0;
  const before = damped?.before ?? at;
  for (let thread = 0; thread < a.length; thread++) {
    const i = a[thread]!;
    const j = b[thread]!;
    const wi = light[i]!;
    const wj = light[j]!;
    if (wi + wj === 0) continue;
    const p = i * 3;
    const q = j * 3;
    const x = at[q]! - at[p]!;
    const y = at[q + 1]! - at[p + 1]!;
    const z = at[q + 2]! - at[p + 2]!;
    const far = Math.sqrt(x * x + y * y + z * z);
    if (far === 0) continue;
    const over = far - long[thread]!;
    const yields = (over > 0 ? gives[thread]! : buckles[thread]!) * perSquare;
    const drawn = lag === 0 ? 0 : (lag * (x * (x - before[q]! + before[p]!) + y * (y - before[q + 1]! + before[p + 1]!) + z * (z - before[q + 2]! + before[p + 2]!))) / far;
    const share = (over + drawn) / (far * ((1 + lag) * (wi + wj) + yields));
    at[p]! += x * share * wi;
    at[p + 1]! += y * share * wi;
    at[p + 2]! += z * share * wi;
    at[q]! -= x * share * wj;
    at[q + 1]! -= y * share * wj;
    at[q + 2]! -= z * share * wj;
  }
}

export function flattenFolds(at: Float64Array, light: Float64Array, { a, b, c, gives }: Folds, perSquare: number, damped?: Damped): void {
  const lag = damped?.lag ?? 0;
  const before = damped?.before ?? at;
  for (let fold = 0; fold < a.length; fold++) {
    const i = a[fold]!;
    const j = b[fold]!;
    const k = c[fold]!;
    const wi = light[i]!;
    const wj = light[j]!;
    const wk = light[k]!;
    const weight = wi + 4 * wj + wk;
    if (weight === 0) continue;
    const share = 1 / ((1 + lag) * weight + gives[fold]! * perSquare);
    for (let axis = 0; axis < 3; axis++) {
      const p = i * 3 + axis;
      const q = j * 3 + axis;
      const r = k * 3 + axis;
      const bent = at[p]! - 2 * at[q]! + at[r]!;
      const off = (lag === 0 ? bent : bent + lag * (bent - before[p]! + 2 * before[q]! - before[r]!)) * share;
      at[p]! -= off * wi;
      at[q]! += 2 * off * wj;
      at[r]! -= off * wk;
    }
  }
}
