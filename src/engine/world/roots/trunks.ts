/** @central The trunks of the jungle as something solid. They are kept in squares, so asking what stands at a spot looks only at the few trees around it. A trunk stops only steps toward its heart, so no one is ever held inside one. */
import { JUNGLE_LAND } from './jungle.ts';
import type { Spot } from './root-plan.ts';

export const TRUNKS = { square: 8, sinks: 2, closer: 1e-4 } as const;

export interface Trunks {
  readonly holds: (at: Spot) => boolean;
  readonly stops: (from: Spot, to: Spot) => boolean;
}

export function layTrunks(rows: Float32Array): Trunks {
  const { square, sinks, closer } = TRUNKS;
  let lowest = Infinity;
  const squares = new Map<string, (readonly [x: number, y: number, z: number, girth: number])[]>();
  for (let at = 0; at < rows.length; at += 4) {
    const trunk = [rows[at]!, rows[at + 1]!, rows[at + 2]!, rows[at + 3]!] as const;
    lowest = Math.min(lowest, trunk[1]);
    const key = `${Math.floor(trunk[0] / square)},${Math.floor(trunk[2] / square)}`;
    squares.set(key, [...(squares.get(key) ?? []), trunk]);
  }
  const around = ([x, y, z]: Spot, isWanted: (heartX: number, heartZ: number) => boolean): boolean => {
    if (y < lowest - sinks) return false;
    const [column, row] = [Math.floor(x / square), Math.floor(z / square)];
    for (let i = column - 1; i <= column + 1; i++) for (let k = row - 1; k <= row + 1; k++) {
      for (const [heartX, foot, heartZ, girth] of squares.get(`${i},${k}`) ?? []) {
        if (Math.hypot(heartX - x, heartZ - z) < girth && y > foot - sinks && y < foot + girth * JUNGLE_LAND.trunkTall && isWanted(heartX, heartZ)) return true;
      }
    }
    return false;
  };
  return {
    holds: (at) => around(at, () => true),
    stops: (from, to) => around(to, (x, z) => Math.hypot(x - to[0], z - to[2]) < Math.hypot(x - from[0], z - from[2]) - closer),
  };
}
