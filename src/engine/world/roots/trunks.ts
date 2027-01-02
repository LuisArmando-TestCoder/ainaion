/** @central The trunks of the jungle as something solid. Each is kept in every square it reaches into, so asking what stands at a spot looks into one square. A trunk stops only steps toward its heart, so no one is ever held inside one. */
import { JUNGLE_LAND } from './jungle.ts';
import type { Spot } from './root-plan.ts';

export const TRUNKS = { square: 8, rowsApart: 65536, sinks: 2, closer: 1e-4 } as const;

export interface Trunks {
  readonly holds: (at: Spot) => boolean;
  readonly stops: (from: Spot, to: Spot) => boolean;
}

export function layTrunks(rows: Float32Array): Trunks {
  const { square, rowsApart, sinks, closer } = TRUNKS;
  let lowest = Infinity;
  const squares = new Map<number, (readonly [x: number, y: number, z: number, girth: number])[]>();
  const squareOf = (metres: number): number => Math.floor(metres / square);
  for (let at = 0; at < rows.length; at += 4) {
    const trunk = [rows[at]!, rows[at + 1]!, rows[at + 2]!, rows[at + 3]!] as const;
    lowest = Math.min(lowest, trunk[1]);
    const [x, , z, girth] = trunk;
    for (let column = squareOf(x - girth); column <= squareOf(x + girth); column++) for (let row = squareOf(z - girth); row <= squareOf(z + girth); row++) {
      const key = column * rowsApart + row;
      const standing = squares.get(key);
      if (standing) standing.push(trunk);
      else squares.set(key, [trunk]);
    }
  }
  const around = ([x, y, z]: Spot, isWanted: (heartX: number, heartZ: number) => boolean): boolean => {
    if (y < lowest - sinks) return false;
    for (const [heartX, foot, heartZ, girth] of squares.get(squareOf(x) * rowsApart + squareOf(z)) ?? []) {
      if (Math.hypot(heartX - x, heartZ - z) < girth && y > foot - sinks && y < foot + girth * JUNGLE_LAND.trunkTall && isWanted(heartX, heartZ)) return true;
    }
    return false;
  };
  return {
    holds: (at) => around(at, () => true),
    stops: (from, to) => around(to, (x, z) => Math.hypot(x - to[0], z - to[2]) < Math.hypot(x - from[0], z - from[2]) - closer),
  };
}
