/** @central Rooms laid out by a picture. The picture of a room says which field of its floor holds what, and whether it is locked there or free (`fieldsOf`). A locked field is the same for ever: its one piece fills it and looks the way its colour says. A free field is filled by the dice of the room, from the things of level 0 (levels/0) that are of that type, each turned to the nearest table with room to sit down before it. What lies on the tables, the light over them and the carpet under them follow by themselves. Paint the pictures in assets/rooms and run `node scripts/read-room-maps.mjs`. */
import { type ColourKey, type ColourMap, type Field, fieldsOf, filled, type Spot, type Stood, takesThings } from '../../mappings/levels/index.ts';
import { around, type Reach } from '../burrow/index.ts';
import { diceOf } from '../dice.ts';
import { range } from './dawn-wonders.ts';
import { HOTEL_CATALOGUE, seedOf } from './hotel-composed.ts';
import { bed, type Furnishing, hearth, HOTEL_PIECES, type Room, shelf, spotBy, table } from './hotel-pieces.ts';
import { carpet, crown } from './hotel-theme.ts';
import { facing, type Looks } from './hotel-uses.ts';
import { type HotelMapping, roomAt } from './level-piece.ts';
import { ROOM_PICTURES } from './room-pictures.ts';

export const PAINTED_ROOM = { metres: 0.2, salt: 631, shelfTall: 3, cupboardTall: 2, fire: 9, light: { up: 2.5, wide: 0.6, power: 13 }, carpet: [0.9, 0.7], onTable: { most: 2, reach: 0.36, apart: 0.12 } } as const;

export const ROOM_KEY: ColourKey = {
  '#e8e4da': null,
  '#7a4a21': { takes: 'shelf', only: 'shelf' },
  '#d9a441': { takes: 'table', only: 'table' },
  '#9b4f9f': { takes: 'bed', only: 'bed' },
  '#d8432f': { takes: 'fire', only: 'fire' },
  '#6f7f8c': { takes: 'range', only: 'range' },
  '#1f5f5a': { takes: 'cupboard', only: 'cupboard' },
  '#3f7fbf': { takes: 'seat', most: 2, apart: 0.35 },
  '#3f9f4f': { takes: 'pot', most: 2, apart: 0.1 },
};

const QUARTER = Math.PI / 2;

const looksAt = (turn: number): Looks => {
  const [ahead, aside] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
  return ahead === 0 ? [0, aside < 0 ? -1 : 1] : [ahead < 0 ? -1 : 1, 0];
};

const offered = (id: string): HotelMapping => HOTEL_CATALOGUE.named(id);
const FLOOR_OFFERS = ['chair', 'cushion', 'armchair', 'couch', 'plant', 'young plant', 'floor vase'].map(offered);
const TABLE_OFFERS = ['candle', 'books', 'open book', 'table vase'].map(offered);

type Locked = (room: Room, ahead: Reach, aside: Reach, looks: Looks) => readonly Furnishing[];

const middleOfReach = ([from, to]: Reach): number => (from + to) / 2;
const kept = ([from, to]: Reach, [least, most]: Reach): Reach => [Math.max(from, least), Math.min(to, most)];

function againstWall(room: Room, ahead: Reach, aside: Reach, looks: Looks): Room {
  const turned = facing(room.place, middleOfReach(ahead), middleOfReach(aside), looks);
  const place: Room['place'] = (along, up, out, paint, manner) => turned(out, up, along, paint, manner);
  return { ...room, place, spot: spotBy(place), half: (looks[0] === 0 ? aside[1] - aside[0] : ahead[1] - ahead[0]) / 2 };
}

const LOCKED: Readonly<Record<string, Locked>> = {
  shelf: ({ place }, ahead, aside, looks) => [shelf(place, ahead, aside, PAINTED_ROOM.shelfTall, looks[0] + looks[1] > 0)],
  table: (room, ahead, aside) => {
    const [x, z] = [middleOfReach(ahead), middleOfReach(aside)];
    const { light: { up, wide, power }, carpet: [beyond, beside] } = PAINTED_ROOM;
    return [
      table(room.place, x, z, ahead[1] - ahead[0], aside[1] - aside[0]),
      crown(room, x, up, z, wide, power),
      carpet(room, kept([ahead[0] - beyond, ahead[1] + beyond], [0, room.deep]), kept([aside[0] - beside, aside[1] + beside], [-room.half, room.half])),
    ];
  },
  bed: ({ place }, ahead, aside, [onward, beside]) => {
    const [long, wide] = onward === 0 ? [aside, ahead] : [ahead, aside];
    const own = facing(place, middleOfReach(ahead), middleOfReach(aside), looksAt(Math.atan2(-beside, -onward)));
    return [bed(own, (long[1] - long[0]) / 2, (wide[1] - wide[0]) / 2, wide[1] - wide[0], { wood: 'wood', quilt: 'quilt' })];
  },
  fire: (...field) => {
    const nook = againstWall(...field);
    return [hearth(nook, 0, -nook.half, PAINTED_ROOM.fire)];
  },
  range: (room, ahead, aside, looks) => {
    const long = looks[0] === 0 ? ahead[1] - ahead[0] : aside[1] - aside[0];
    return [range(againstWall(room, ahead, aside, looks), around(0, long))];
  },
  cupboard: ({ place }, ahead, aside, looks) => [shelf(place, ahead, aside, PAINTED_ROOM.cupboardTall, looks[0] + looks[1] > 0, 'bottles')],
};

const reachesOf = ({ accepting: { where: { at: [x, , z], turn, deep, half } } }: Field): readonly [ahead: Reach, aside: Reach] => {
  const isAcross = looksAt(turn)[0] === 0;
  return [around(x, 2 * (isAcross ? half : deep)), around(z, 2 * (isAcross ? deep : half))];
};

function lockedIn(room: Room, field: Field): readonly Furnishing[] {
  const made = LOCKED[field.accepting.only ?? ''];
  if (!made) throw new Error(`Nobody knows how to lock a ${field.accepting.takes}`);
  return made(room, ...reachesOf(field), looksAt(field.accepting.where.turn));
}

function onTable(field: Field, dice: () => number): readonly Stood<HotelMapping>[] {
  const [ahead, aside] = reachesOf(field);
  const { most, reach, apart } = PAINTED_ROOM.onTable;
  const strip = takesThings({ tall: HOTEL_PIECES.table.top, half: reach / 2, deep: (ahead[1] - ahead[0]) / 2 });
  return [aside[0] + reach / 2, aside[1] - reach / 2].flatMap((z) => filled({ ...strip, where: { ...strip.where, at: [(ahead[0] + ahead[1]) / 2, 0, z] }, limits: { ...strip.limits, most, apart } }, TABLE_OFFERS, { dice, kinds: 'each another' }));
}

const GATHERS: readonly string[] = ['table', 'fire'];

function turnsTo(round: readonly Field[]): (spot: Spot) => number {
  return ([x, , z]) => {
    const ways = round.map((each): readonly [number, number] => {
      const [ahead, aside] = reachesOf(each);
      return [Math.max(ahead[0], Math.min(ahead[1], x)) - x, Math.max(aside[0], Math.min(aside[1], z)) - z];
    });
    const [along, across] = ways.reduce<readonly [number, number]>((best, way) => (Math.hypot(...way) < Math.hypot(...best) ? way : best), [Infinity, Infinity]);
    return Math.round(Math.atan2(across, along) / QUARTER) * QUARTER;
  };
}

export function painted(map: ColourMap, key: ColourKey): (room: Room) => readonly Furnishing[] {
  const fields = fieldsOf(map, key);
  const [locked, free] = [fields.filter(({ isLocked }) => isLocked), fields.filter(({ isLocked }) => !isLocked)];
  const tables = locked.filter(({ accepting }) => accepting.takes === 'table');
  const gathersRound = locked.filter(({ accepting }) => GATHERS.includes(accepting.takes));
  return (room) => {
    const dice = diceOf(seedOf(room), PAINTED_ROOM.salt);
    const turnAt = turnsTo(gathersRound);
    const stood = [...free.flatMap(({ accepting }) => filled(accepting, FLOOR_OFFERS, { dice, kinds: 'alike', turnAt })), ...tables.flatMap((each) => onTable(each, dice))];
    return [...locked.flatMap((field) => lockedIn(room, field)), ...stood.flatMap(({ thing: { made }, at, turn }) => (made ? [made(roomAt(room, at, turn))] : []))];
  };
}

type Named<Picture> = Picture extends `${infer Name}-what` ? Name : never;
export type PaintedName = Named<keyof typeof ROOM_PICTURES>;

export const paintedRoom = (name: PaintedName): ((room: Room) => readonly Furnishing[]) => painted({ metres: PAINTED_ROOM.metres, what: ROOM_PICTURES[`${name}-what`], holds: ROOM_PICTURES[`${name}-holds`] }, ROOM_KEY);
