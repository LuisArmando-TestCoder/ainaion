/** @central Leaves gathered into cells of ground, so that a view draws only the cells it can see. Leaves of one cell lie side by side in the buffer, and neighbouring cells that are both seen are drawn as one run. */
import type { Mat4 } from '../../src/engine/math/mat4.ts';
import { LEAF_FLOATS } from '../../src/engine/mesh/woodland/parts.ts';

const CELL = { metres: 9, margin: 1.6 } as const;

interface Cell {
  readonly first: number;
  readonly count: number;
  readonly low: readonly number[];
  readonly high: readonly number[];
}

export interface Run {
  readonly first: number;
  readonly count: number;
}

export interface Gathered {
  readonly leaves: Float32Array<ArrayBuffer>;
  readonly cells: readonly Cell[];
}

export function gatherLeaves(loose: Float32Array): Gathered {
  const groups = new Map<number, number[]>();
  for (let start = 0; start < loose.length; start += LEAF_FLOATS) {
    const key = Math.floor(loose[start]! / CELL.metres) * 4096 + Math.floor(loose[start + 2]! / CELL.metres);
    const group = groups.get(key);
    if (group) group.push(start);
    else groups.set(key, [start]);
  }
  const leaves = new Float32Array(loose.length);
  let filled = 0;
  const cells = [...groups.entries()].sort(([one], [other]) => one - other).map(([, starts]): Cell => {
    const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    const first = filled / LEAF_FLOATS;
    for (const start of starts) {
      for (let float = 0; float < LEAF_FLOATS; float++) leaves[filled + float] = loose[start + float]!;
      for (let axis = 0; axis < 3; axis++) {
        low[axis] = Math.min(low[axis]!, loose[start + axis]! - CELL.margin);
        high[axis] = Math.max(high[axis]!, loose[start + axis]! + CELL.margin);
      }
      filled += LEAF_FLOATS;
    }
    return { first, count: starts.length, low, high };
  });
  return { leaves, cells };
}

const SIDES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1]] as const;

export function runsSeen({ cells }: Gathered, toClip: Mat4): readonly Run[] {
  const planes = SIDES.map(([row, sign]) => [0, 1, 2, 3].map((column) => sign * toClip[column * 4 + row]! + (row === 2 ? 0 : toClip[column * 4 + 3]!)));
  const isSeen = ({ low, high }: Cell): boolean => planes.every(([a, b, c, d]) => a! * (a! > 0 ? high : low)[0]! + b! * (b! > 0 ? high : low)[1]! + c! * (c! > 0 ? high : low)[2]! + d! >= 0);
  return cells.filter(isSeen).reduce<Run[]>((runs, { first, count }) => {
    const last = runs.at(-1);
    return last && last.first + last.count === first ? [...runs.slice(0, -1), { first: last.first, count: last.count + count }] : [...runs, { first, count }];
  }, []);
}
