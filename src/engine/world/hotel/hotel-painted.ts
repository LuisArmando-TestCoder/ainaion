/** @central Rooms laid out by a picture. The picture of a room says which field of its floor holds what, and whether it is locked there or free (`fieldsOf`). A locked field is the same for ever: its one piece fills it and looks the way its colour says. A free field is filled by the dice of the room, from every piece of that type, each turned to the nearest table with room to sit down before it. What lies on the tables, the light over them and the carpet under them follow by themselves. Paint the pictures in assets/rooms and run `node scripts/read-room-maps.mjs`. */
import { type Accepted, type ColourKey, type ColourMap, type Field, fieldsOf, filled, LEVEL_0, SMALL_THING, type Spot, type Stood, takesThings } from '../../mappings/levels/index.ts';
import { around, type Reach } from '../burrow/index.ts';
import { diceOf } from '../dice.ts';
import { range } from './dawn-wonders.ts';
import { bed, candle, carriable, chair, couch, type Furnished, type Furnishing, hearth, HOTEL_PIECES, plant, type Room, shelf, spotBy, table, vase } from './hotel-pieces.ts';
import { carpet, crown, cushion, thing } from './hotel-theme.ts';
import { openBook } from './hotel-trinkets.ts';
import { facing, type Looks } from './hotel-uses.ts';
import { ROOM_PICTURES } from './room-pictures.ts';

type Made = (room: Room, spot: Spot, looks: Looks) => Furnished;
interface Offer extends Accepted {
  readonly made: Made;
}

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
const FAR = 0.02;
const { stepsIn } = LEVEL_0.sits;

const looksAt = (turn: number): Looks => {
  const [ahead, aside] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
  return ahead === 0 ? [0, aside < 0 ? -1 : 1] : [ahead < 0 ? -1 : 1, 0];
};

const seat = (id: string, deep: number, wide: number, made: Made): Offer => ({
  id, types: ['seat'], tall: 1.1, kilograms: 40, footing: { out: [(deep + stepsIn) / 2, wide / 2] },
  made: (room, [x, , z], looks) => made(room, [x - (looks[0] * stepsIn) / 2, 0, z - (looks[1] * stepsIn) / 2], looks),
});
const pot = (id: string, half: number, made: Made): Offer => ({ id, types: ['pot'], tall: 1.9, kilograms: 30, footing: { out: [half, half] }, made });
const small = (id: string, out: readonly [number, number], made: Made): Offer => ({ id, types: [SMALL_THING], tall: 0.5, kilograms: 2, footing: { out }, made });

const sofa = (wide: number): Offer => seat('couch', HOTEL_PIECES.couch.deep, wide, (room, [x, , z], looks) => couch(facing(room.place, x, z, looks), 0, 0, wide, -1));

const FLOOR_OFFERS: readonly Offer[] = [
  seat('chair', HOTEL_PIECES.chair.seat[0] + FAR, HOTEL_PIECES.chair.seat[1], ({ place }, [x, , z], looks) => chair(place, x, z, looks)),
  seat('cushion', 0.55, 0.55, ({ place }, [x, , z], looks) => cushion(place, x, z, [0.55, 0.14], looks, 'velvet')),
  sofa(1),
  sofa(1.4),
  pot('plant', 0.24, ({ spot }, [x, , z]) => plant(spot(x, 0, z), 1.5)),
  pot('young plant', 0.24, ({ spot }, [x, , z]) => plant(spot(x, 0, z), 0.9)),
  pot('vase', 0.25, ({ spot }, [x, , z]) => vase(spot(x, 0, z), 0.9, 'pottery')),
];

const TABLE_OFFERS: readonly Offer[] = [
  small('candle', [0.07, 0.07], ({ spot }, at) => candle(spot(...at))),
  small('books', [0.16, 0.12], ({ place }, [ahead, up, aside]) => carriable(thing('books', place(around(ahead, 0.32), [up, up + 0.06], around(aside, 0.24), 'quilt', 'soft')), { by: 'rim', out: [0.16, 0.12], up: 0.03, radius: 0.03, kilograms: 1.5 })),
  small('open book', [0.2, 0.15], (room, at) => openBook(room, [...at], [0.4, 0.3])),
  small('vase', [0.16, 0.16], ({ spot }, at) => vase(spot(...at), 0.28, 'pottery')),
];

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

function onTable(field: Field, dice: () => number): readonly Stood<Offer>[] {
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
    const dice = diceOf(Math.floor(room.cell.dice * 0x1000000), PAINTED_ROOM.salt);
    const turnAt = turnsTo(gathersRound);
    const stood = [...free.flatMap(({ accepting }) => filled(accepting, FLOOR_OFFERS, { dice, kinds: 'alike', turnAt })), ...tables.flatMap((each) => onTable(each, dice))];
    return [...locked.flatMap((field) => lockedIn(room, field)), ...stood.map(({ thing: { made }, at, turn }) => made(room, at, looksAt(turn)))];
  };
}

type Named<Picture> = Picture extends `${infer Name}-what` ? Name : never;
export type PaintedName = Named<keyof typeof ROOM_PICTURES>;

export const paintedRoom = (name: PaintedName): ((room: Room) => readonly Furnishing[]) => painted({ metres: PAINTED_ROOM.metres, what: ROOM_PICTURES[`${name}-what`], holds: ROOM_PICTURES[`${name}-holds`] }, ROOM_KEY);
