/** @central One row of numbers on its way between two steps: every number goes evenly, and the turn in it goes the short way round. */
import type { Quaternion } from '../engine/math/index.ts';

const turnIn = (row: Float32Array, at: number): Quaternion => [row[at]!, row[at + 1]!, row[at + 2]!, row[at + 3]!];
const facing = (from: Quaternion, to: Quaternion): 1 | -1 => (from.reduce((sum, part, which) => sum + part * to[which]!, 0) < 0 ? -1 : 1);

export function blendedRow(before: Float32Array, after: Float32Array, turn: number, blend: number, staysNewest: (column: number, moved: number) => boolean = () => false): Float32Array {
  const between = after.map((newest, column) => {
    const moved = newest - before[column]!;
    return staysNewest(column, moved) ? newest : newest - moved * (1 - blend);
  });
  const [from, to] = [turnIn(before, turn), turnIn(after, turn)];
  const way = facing(from, to);
  between.set(to.map((part, which) => part * blend + from[which]! * way * (1 - blend)), turn);
  return between;
}
