/** @central The small things of the hotels that a hand can take up: which ones stand on something that holds small things, and what a hotel hands over so that they can be taken and put down. A small thing that stands on the floor belongs to the room and stays where it is. What lies as flat as a chart or a cloth takes no room from what is put on it. */
import { type Accepting, onPatch, SMALL_THING, type Spot } from '../../mappings/levels/index.ts';
import type { Block } from '../burrow/index.ts';
import { type LaidPlace, laidOut } from '../laid-things.ts';
import { type Furnished, type SmallThing, standsAt, together } from './hotel-pieces.ts';

export const HOTEL_LAID = { level: 0.03, flat: 0.02 } as const;

const standsOn = (at: Spot) => ({ takes, where }: Accepting): boolean => {
  const [ahead, across] = onPatch(where, at);
  return takes === SMALL_THING && Math.abs(where.at[1] + where.tall - at[1]) < HOTEL_LAID.level && Math.abs(ahead) <= where.deep && Math.abs(across) <= where.half;
};

export function settled(room: Furnished): Furnished {
  const isOnTable = ({ at }: SmallThing): boolean => room.accepts.some(standsOn(at));
  const [free, kept] = [room.laid.filter(isOnTable), room.laid.filter((each) => !isOnTable(each))];
  return { ...together([room, ...kept.map(({ piece }) => ({ ...piece, stands: [] }))]), laid: free };
}

const laidIn = ({ accepts, laid, stands }: Furnished): Pick<LaidPlace, 'accepts' | 'things' | 'fast'> => {
  const ways = new Set<Block>(laid.flatMap(({ piece }) => piece.stands));
  return { accepts, things: laid, fast: stands.filter((stand) => !ways.has(stand) && stand.high[1] - stand.low[1] > HOTEL_LAID.flat).map(standsAt) };
};

type Rooms = ReadonlyMap<string, Furnished>;
export interface HousedThing extends SmallThing {
  readonly cell: string;
}

export const smallThingsOf = (rooms: Rooms): readonly HousedThing[] => [...rooms].flatMap(([cell, { laid }]) => laid.map((thing) => ({ ...thing, cell })));
export const laidInRooms = (rooms: Rooms): Omit<LaidPlace, 'frame' | 'reach'> => laidOut([...rooms.values()].map(laidIn));
