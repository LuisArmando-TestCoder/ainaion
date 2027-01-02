/** @central All that a person shows besides their body, in one row: the portal they hold open, the board they ride or carry, how they burn, what they wear, and the colour the relay gave them. The relay passes the row on and reads only two parts of it: it puts the colour in, and judges the portal by the same rule as every page (`heldWayIn`), so whatever is put in the room that is left at its end reaches the others without a new relay. The row goes out together with the body it belongs to, and only when it has changed. The place of the board is told from the pelvis, which makes it a small number. What comes in was sent by a stranger, so each part that makes no sense is taken for nothing. */
import { type Outfit, outfitBits, outfitIn } from '../body/garments.ts';
import { add, length, scale, sub, type Vec3 } from '../math/vec3.ts';
import { PERSON_WIRE } from './person-wire.ts';
import { isHeldFrom, NO_WAY, type SharedWay, WAY_FIELDS, wayIn, wayRow } from './way-wire.ts';

export type Turn = readonly [x: number, y: number, z: number, w: number];

export interface SharedBoard {
  readonly at: Vec3;
  readonly turn: Turn;
}

export interface Belongings {
  readonly way: SharedWay | undefined;
  readonly board: SharedBoard | undefined;
  readonly burning: number;
  readonly outfit: Outfit;
}

export const BELONGINGS_WIRE = { perTurn: 10_000, reach: 80, longestTurn: 1.1, shortestTurn: 0.05, mostBurning: 2 ** 28, room: 48 } as const;

const BOARD_AT = WAY_FIELDS;
const PLACE_AT = BOARD_AT + 1;
const TURN_AT = PLACE_AT + 3;
const BURNING_AT = TURN_AT + 4;
const COLOUR_AT = BURNING_AT + 1;
const OUTFIT_AT = COLOUR_AT + 1;
export const BELONGINGS_FIELDS: number = BELONGINGS_WIRE.room;
export const NO_BELONGINGS: Int32Array = new Int32Array(BELONGINGS_FIELDS);

export function belongingsRow({ way, board, burning, outfit }: Belongings, pelvis: Vec3): Int32Array {
  const row = new Int32Array(BELONGINGS_FIELDS);
  row.set(wayRow(way));
  if (board) row.set([1, ...scale(sub(board.at, pelvis), PERSON_WIRE.perMetre), ...board.turn.map((part) => part * BELONGINGS_WIRE.perTurn)].map(Math.round), BOARD_AT);
  row[BURNING_AT] = burning;
  row[OUTFIT_AT] = outfitBits(outfit);
  return row;
}

export const wornColour = (row: Int32Array, colour: number): Int32Array => row.with(COLOUR_AT, colour);

export const colourIn = (row: Int32Array): number => row[COLOUR_AT]!;
export const wayPartOf = (row: Int32Array): Int32Array => row.subarray(0, WAY_FIELDS);

export function heldWayIn(row: Int32Array, holder: Vec3): SharedWay | undefined {
  const way = wayIn(wayPartOf(row));
  return way && isHeldFrom(way, holder) ? way : undefined;
}

export function withoutWay(row: Int32Array): Int32Array {
  const bare = row.slice();
  bare.set(NO_WAY);
  return bare;
}

function boardIn(row: Int32Array, pelvis: Vec3): SharedBoard | undefined {
  if (row[BOARD_AT] !== 1) return undefined;
  const offset = scale([row[PLACE_AT]!, row[PLACE_AT + 1]!, row[PLACE_AT + 2]!], 1 / PERSON_WIRE.perMetre);
  const turn = Array.from(row.subarray(TURN_AT, BURNING_AT), (part) => part / BELONGINGS_WIRE.perTurn) as unknown as Turn;
  const long = Math.hypot(...turn);
  const isBoard = length(offset) <= BELONGINGS_WIRE.reach && long >= BELONGINGS_WIRE.shortestTurn && long <= BELONGINGS_WIRE.longestTurn;
  return isBoard ? { at: add(pelvis, offset), turn } : undefined;
}

export function belongingsIn(row: Int32Array, pelvis: Vec3): Belongings {
  const burning = row[BURNING_AT]!;
  return { way: heldWayIn(row, pelvis), board: boardIn(row, pelvis), burning: burning > 0 && burning < BELONGINGS_WIRE.mostBurning ? burning : 0, outfit: outfitIn(row[OUTFIT_AT]!) };
}
