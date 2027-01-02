/** @central How a thing that the hotels can draw becomes a mapping. A piece says itself how large it is and what it accepts, so both are measured from it, in a plain room, and not written down a second time. A piece draws itself in a room whose origin is its own spot and whose ahead is the way it faces (`roomAt`), so it can be set down anywhere, at any quarter turn and on any top, without knowing where that is. `put` is the short word for a place where one thing stands still. */
import { type Accepting, type Footing, LEVEL_0, type Mapping, type Patch, type Slot, type Spot, type TypeId } from '../../mappings/levels/index.ts';
import { block, boundsOf } from '../burrow/index.ts';
import type { HotelSpot } from './hotel-measures.ts';
import { type Furnished, type Room, roomIn, sorted } from './hotel-pieces.ts';

export type Draws = (room: Room) => Furnished;
export type HotelMapping = Mapping<Draws>;

const QUARTER = Math.PI / 2;
const PLAIN = roomIn({ name: 'plain', kind: 'hall', level: 0, dice: 1, doorAt: 'far', ...block([0, 8], [0, 2.4], [-4, 4]) });

export function roomAt(room: Room, [ahead, up, aside]: Spot, turn: number): Room {
  const quarters = Math.round(turn / QUARTER);
  if (Math.abs(quarters * QUARTER - turn) > 1e-6) throw new Error(`The pieces of the hotels are boxes along its walls, so ${turn} is no way for one to face`);
  const [cos, sin] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
  const turned = (along: number, beside: number): readonly [number, number] => [ahead + along * cos - beside * sin, aside + along * sin + beside * cos];
  return {
    ...room,
    tall: room.tall - up,
    spot: (along, over, beside) => {
      const [x, z] = turned(along, beside);
      return room.spot(x, up + over, z);
    },
    place: (along, over, beside, paint, manner) => {
      const [[fromX, fromZ], [toX, toZ]] = [turned(along[0], beside[0]), turned(along[1], beside[1])];
      return room.place(sorted(fromX, toX), [up + over[0], up + over[1]], sorted(fromZ, toZ), paint, manner);
    },
  };
}

export const facingAhead = (draws: Draws): Draws => (room) => draws(roomAt(room, [0, 0, 0], -QUARTER));

interface Told {
  readonly id: string;
  readonly types: readonly TypeId[];
  readonly kilograms: number;
  readonly draws: Draws;
  readonly before?: number;
  readonly out?: Footing['out'];
  readonly isRound?: boolean;
  readonly tall?: number;
  readonly holds?: (top: Accepting) => readonly Slot[];
}

export function piece({ id, types, kilograms, draws, before = 0, out, isRound = false, tall, holds = (top) => [top] }: Told): HotelMapping {
  const own = draws(PLAIN);
  const { low, high } = boundsOf(own.stands.length > 0 ? own.stands : own.blocks);
  const middle: HotelSpot = out ? [0, 0, 0] : [(low[0] + high[0]) / 2, 0, (low[2] + high[2]) / 2];
  const [ahead, across] = out ?? [(high[0] - low[0]) / 2, (high[2] - low[2]) / 2];
  const centred: Draws = (room) => draws(roomAt(room, [-middle[0] - before / 2, 0, -middle[2]], 0));
  return {
    id,
    types,
    kilograms,
    tall: tall ?? high[1],
    footing: { out: [ahead + before / 2, across], isRound },
    accepts: centred(PLAIN).accepts.flatMap(holds),
    made: centred,
  };
}

export const seat = (told: Omit<Told, 'types' | 'kilograms' | 'before'> & { readonly types?: readonly TypeId[] }): HotelMapping => piece({ kilograms: 40, before: LEVEL_0.sits.stepsIn, ...told, types: ['seat', ...(told.types ?? [])] });

const HEAD_ROOM = 2;

interface Put {
  readonly takes: string;
  readonly only?: string;
  readonly at: readonly [ahead: number, aside: number];
  readonly deep: number;
  readonly half: number;
  readonly up?: number;
  readonly turn?: number;
  readonly tall?: number;
  readonly most?: number;
  readonly apart?: number;
}

export function put({ takes, only, at: [ahead, aside], deep, half, up = 0, turn = 0, tall = HEAD_ROOM, most = 1, apart = 0 }: Put): Slot {
  const where: Patch = { at: [ahead, 0, aside], tall: up, turn, deep, half };
  return { takes, ...(only !== undefined && { only }), how: { does: 'stands' }, where, limits: { most, tall, kilograms: Infinity, apart }, fills: { kinds: 'alike', strays: 0 } };
}
