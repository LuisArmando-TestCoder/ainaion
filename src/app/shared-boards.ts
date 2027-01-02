/** @central The hoverboard of somebody else, between the row that is drawn and the few numbers that go over the line. Whoever rides leans with the whole body, which is sent already, so the board needs only its place and its turn. A rider in a doorway has the board on the side where the middle of it is. */
import { add, rotateByQuaternion, type Vec3 } from '../engine/math/index.ts';
import type { CastingBody } from '../engine/gpu/index.ts';
import type { SharedBoard } from '../engine/net/index.ts';
import { ON_THE_BOARD } from '../engine/physics/index.ts';
import { BOARD_ROW, BOARD_ROW_FLOATS, HOVERBOARD } from '../engine/world/index.ts';
import type { Half } from './half-through.ts';

export function boardToShare(row: Float32Array): SharedBoard {
  const [x, y, z, w] = row.subarray(BOARD_ROW.turn) as unknown as readonly [number, number, number, number];
  return { at: [row[BOARD_ROW.at]!, row[BOARD_ROW.at + 1]!, row[BOARD_ROW.at + 2]!], turn: [x, y, z, w] };
}

export function boardRowOf({ at, turn }: SharedBoard): Float32Array {
  const row = new Float32Array(BOARD_ROW_FLOATS);
  row.set(turn, BOARD_ROW.turn);
  row.set(at, BOARD_ROW.at);
  row[BOARD_ROW.own] = ON_THE_BOARD.number;
  return row;
}

export const boardOnThisSide = ({ person: { board }, clip: [x, y, z, w] }: Half): SharedBoard | undefined => (board && board.at[0] * x + board.at[1] * y + board.at[2] * z + w >= 0 ? board : undefined);

export function boardCasting({ at, turn }: SharedBoard): CastingBody {
  const size = turn.reduce((sum, part) => sum + part * part, 0);
  const radius = ON_THE_BOARD.shades * size;
  const end = (way: number): Vec3 => add(at, rotateByQuaternion(turn, [0, 0, way * (HOVERBOARD.long / 2 - ON_THE_BOARD.shades)]));
  return [{ from: end(-1), to: end(1), fromRadius: radius, toRadius: radius }];
}

export function rowsTogether(rows: readonly Float32Array[]): Float32Array {
  const all = new Float32Array(rows.length * BOARD_ROW_FLOATS);
  rows.forEach((row, which) => all.set(row, which * BOARD_ROW_FLOATS));
  return all;
}
