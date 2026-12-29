/** @central The rooms of the hotel, each one of its kind: how large it wishes to be, what it wears, and what stands in it. A room is written against its own walls: ahead runs from the wall of its window to the wall of its door, aside from its middle, so it can be placed anywhere, and turned or mirrored, without a change here. Add a room by adding it to the list; the burrow finds it a place. */
import { around, type Reach, type RoomWish } from '../burrow/index.ts';
import type { Wear } from './hotel-paints.ts';
import { basin, bed, bench, candle, carpetOf, chair, chandelier, couch, frame, type Furnished, type Furnishing, hearth, lantern, pillar, plant, type Room, shelf, standing, table, vase } from './hotel-pieces.ts';
import { chessman, chest, crystals, fountain, harp, piano, planets, shellBath, shipsWheel, stage, still, teaTable, telescope } from './hotel-wonders.ts';

export interface Theme {
  readonly name: string;
  readonly room: Omit<RoomWish, 'name'>;
  readonly wear: Wear;
  readonly furnish: (room: Room) => readonly Furnishing[];
}

const OFF = 0.03;
const thing = (name: string, ...blocks: Furnished['blocks']): Furnished => standing(name, { blocks });
const carpet = ({ place }: Room, ahead: Reach, aside: Reach): Furnishing => ({ blocks: [carpetOf(place, ahead, aside)] });
const hung = ({ spot, tall }: Room, ahead: number, up: number, aside: number, power: number): Furnished => lantern(spot(ahead, up, aside), tall - up, power);
const crown = ({ spot, tall }: Room, ahead: number, up: number, aside: number, wide: number, power: number): Furnished => chandelier(spot(ahead, up, aside), wide, tall - up, power);

export const HOTEL_THEMES: readonly Theme[] = [
  {
    name: 'the moon room',
    room: { deep: 6.2, wide: 5.6, tall: 3.6, windows: 2 },
    wear: { floor: 'parquet', wall: 'silk', ceiling: 'stars', silk: [0.035, 0.05, 0.14], pattern: 'moons', cloth: [0.05, 0.08, 0.24], wood: [0.6, 0.62, 0.8], stone: [0.3, 0.32, 0.4], lamp: [0.78, 0.8, 1] },
    furnish: (room) => [
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.7, { wood: 'lacquer', quilt: 'velvet' }),
      table(room.place, 1.12, 0.96, 0.84, 1.3),
      telescope(room, 1.12, 0.96),
      planets(room, 2.9, -room.half + 1),
      shelf(room.place, [4.2, 5.6], [-room.half + 0.01, -room.half + 0.32], 2.2, true),
      carpet(room, [2, 5], [-1.2, 0.9]),
      frame(room.place, [1.6, 2.7], [1.2, 2.3], room.half, 'chart'),
      hung(room, 3.6, 2.5, 0, 8),
      candle(room.spot(0.35, 0, room.half - 0.4)),
    ],
  },
  {
    name: 'the tea room',
    room: { deep: 5.4, wide: 5, tall: 2.8, windows: 1 },
    wear: { floor: 'tatami', wall: 'shoji', ceiling: 'beams', silk: [0.6, 0.54, 0.42], pattern: 'waves', cloth: [0.42, 0.08, 0.05], wood: [0.95, 0.85, 0.7], stone: [0.3, 0.32, 0.27], lamp: [1, 0.76, 0.5] },
    furnish: (room) => [
      teaTable(room, 2.2, 0),
      ...[[1.25, 0], [3.15, 0], [2.2, -0.85], [2.2, 0.85]].map(([ahead, aside]) => thing('cushion', room.place(around(ahead!, 0.5), [0, 0.09], around(aside!, 0.5), 'velvet', 'soft'))),
      thing('futon', room.place([3.1, 5.2], [0, 0.16], [room.half - 1.3, room.half - 0.1], 'linen', 'soft'), room.place([3.08, 4.6], [0.16, 0.24], [room.half - 1.31, room.half - 0.09], 'quilt', 'soft')),
      thing('alcove', room.place([3.6, 5], [0, 0.3], [-room.half, -room.half + 0.5], 'lacquer', 'shades')),
      vase(room.spot(4.6, 0.3, -room.half + 0.26), 0.5, 'pottery'),
      frame(room.place, [3.7, 4.3], [0.9, 2.3], -room.half, 'chart', 'darkwood'),
      hung(room, 2.2, 1.7, 0, 6),
      hung(room, 4.4, 1.9, -room.half + 0.5, 2.2),
    ],
  },
  {
    name: 'the winter garden',
    room: { deep: 6.6, wide: 6, tall: 3.7, windows: 2 },
    wear: { floor: 'mosaic', wall: 'silk', ceiling: 'coffers', silk: [0.05, 0.16, 0.08], pattern: 'flowers', cloth: [0.1, 0.28, 0.1], wood: [0.8, 0.95, 0.7], stone: [0.12, 0.34, 0.27], lamp: [1, 0.86, 0.56] },
    furnish: (room) => [
      fountain(room, 3, 0),
      ...[[0.4, 0], [1.3, -2.5], [2.3, -2.55], [3.4, -2.5], [1.2, 2.55], [2.2, 2.5], [6.1, 2.5], [6.1, -2.5], [4.4, -2.55]].map(([ahead, aside], nth) => plant(room.spot(ahead!, 0, aside!), nth === 0 ? 0.4 : 1.1 + ((nth * 7) % 5) * 0.28)),
      couch(room.place, 4.4, room.half - 0.8, 1.4, 1),
      couch(room.place, 5.3, -1.6, 1.2, 1),
      ...[[1.8, -1.6], [1.8, 1.6], [4.6, 0]].map(([ahead, aside]) => hung(room, ahead!, 2.5, aside!, 5)),
    ],
  },
  {
    name: 'the red theatre',
    room: { deep: 7.4, wide: 6, tall: 3.7, windows: 1 },
    wear: { floor: 'boards', wall: 'velvet', ceiling: 'coffers', silk: [0.3, 0.03, 0.03], pattern: 'lozenges', cloth: [0.4, 0.035, 0.04], wood: [0.9, 0.7, 0.6], stone: [0.4, 0.34, 0.28], lamp: [1, 0.6, 0.34] },
    furnish: (room) => [
      stage(room, [0.6, 2.4], 1.7, 3.2),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.7, { wood: 'gilt', quilt: 'velvet' }),
      ...[-1.4, 0, 1.4].map((aside) => couch(room.place, 3.9, aside, 1.1, 1)),
      couch(room.place, 5.2, -1.5, 1.6, 1),
      carpet(room, [4.5, 7.3], [-0.55, 0.55]),
      crown(room, 4.3, 2.55, 0, 0.6, 11),
      ...[-1, 1].map((side) => hung(room, 2.7, 2.3, side * (room.half - 0.4), 3.4)),
    ],
  },
  {
    name: 'the music room',
    room: { deep: 6.4, wide: 6.2, tall: 3.5, windows: 2 },
    wear: { floor: 'parquet', wall: 'silk', ceiling: 'coffers', silk: [0.42, 0.36, 0.25], pattern: 'stripes', cloth: [0.12, 0.24, 0.26], wood: [1.15, 0.95, 0.72], stone: [0.5, 0.46, 0.38], lamp: [1, 0.75, 0.48] },
    furnish: (room) => [
      carpet(room, [1, 3.8], [-2.8, 0.2]),
      piano(room, 1.6, -1.5),
      thing('stool', room.place(around(1, 0.36), [0, 0.46], around(-1.5, 0.8), 'velvet')),
      harp(room, 1.4, 1.6),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.6, { wood: 'wood', quilt: 'silk' }),
      couch(room.place, 5, -1.9, 1.7, 1),
      frame(room.place, [2.2, 3.7], [1.1, 2.2], room.half, 'picture'),
      crown(room, 3.2, 2.35, 0, 0.55, 12),
    ],
  },
  {
    name: "the captain's cabin",
    room: { deep: 5.6, wide: 5, tall: 2.8, windows: 1 },
    wear: { floor: 'boards', wall: 'wood', ceiling: 'beams', silk: [0.12, 0.2, 0.24], pattern: 'waves', cloth: [0.06, 0.17, 0.25], wood: [0.95, 0.68, 0.48], stone: [0.3, 0.27, 0.22], lamp: [1, 0.62, 0.3] },
    furnish: (room) => [
      shipsWheel(room, 0.95, -1.1),
      thing('bunk', room.place([3.4, 5.5], [0, 0.55], [room.half - 1.1, room.half], 'darkwood', 'shades'), room.place([3.45, 5.45], [0.55, 0.7], [room.half - 1.08, room.half - OFF], 'quilt', 'soft'), room.place([3.4, 5.5], [2.3, 2.45], [room.half - 1.15, room.half], 'darkwood', 'soft'), room.place([3.4, 3.7], [0.55, 2.3], [room.half - 1.12, room.half - 1.06], 'velvet', 'soft'), room.place([5.2, 5.5], [0.55, 2.3], [room.half - 1.12, room.half - 1.06], 'velvet', 'soft')),
      table(room.place, 2.5, -0.2, 1.5, 1),
      thing('sea chart', room.place(around(2.5, 1.2), [0.77, 0.776], around(-0.2, 0.75), 'chart', 'soft')),
      candle(room.spot(3.05, 0.777, 0.1)),
      chair(room.place, 3.5, -0.4, 1),
      chest(room.place, 2.1, room.half - 0.4),
      chest(room.place, 4.7, -room.half + 0.4),
      frame(room.place, [2.3, 4], [1.1, 2.2], -room.half, 'chart', 'darkwood'),
      hung(room, 2.6, 2, -0.2, 7),
      hung(room, 4.8, 2.1, -room.half + 0.6, 2.4),
    ],
  },
  {
    name: 'the chess room',
    room: { deep: 6.6, wide: 5.8, tall: 3.5, windows: 1 },
    wear: { floor: 'chequer', wall: 'marble', ceiling: 'coffers', silk: [0.08, 0.08, 0.09], pattern: 'lozenges', cloth: [0.1, 0.1, 0.12], wood: [0.42, 0.4, 0.42], stone: [0.62, 0.6, 0.56], lamp: [1, 0.88, 0.7] },
    furnish: (room) => [
      ...(['rook', 'king', 'queen', 'rook'] as const).map((kind, nth) => chessman(room, kind, true, 1.2 + nth * 0.75, -room.half + 0.45)),
      ...(['rook', 'queen', 'king'] as const).map((kind, nth) => chessman(room, kind, false, 1.2 + nth * 0.75, room.half - 0.45)),
      ...[[1.6, -1.2], [2.8, -0.9], [3.6, -1.4]].map(([ahead, aside]) => chessman(room, 'pawn', true, ahead!, aside!)),
      ...[[1.3, 1], [2.2, 0.7], [3, 1.3]].map(([ahead, aside]) => chessman(room, 'pawn', false, ahead!, aside!)),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.6, { wood: 'lacquer', quilt: 'linen' }),
      couch(room.place, 5.3, -room.half + 0.85, 1.4, 1),
      crown(room, 2.4, 2.5, 0, 0.6, 13),
    ],
  },
  {
    name: 'the fireside room',
    room: { deep: 6, wide: 5.8, tall: 3.1, windows: 1 },
    wear: { floor: 'boards', wall: 'rock', ceiling: 'beams', silk: [0.2, 0.12, 0.06], pattern: 'lozenges', cloth: [0.33, 0.12, 0.05], wood: [0.85, 0.62, 0.42], stone: [0.2, 0.175, 0.15], lamp: [1, 0.55, 0.24] },
    furnish: (room) => [
      hearth(room, 2.5, -room.half, 7),
      couch(room.place, 1.2, -0.7, 1.2, -1),
      couch(room.place, 3.9, -0.8, 1.2, 1),
      carpet(room, [1.5, 3.6], [-1.75, 0.7]),
      thing('logs', ...[0.1, 0.24, 0.38].map((up, nth) => room.place([4.6, 5.3], [up - 0.1, up + 0.03], [-room.half + 0.05, -room.half + 0.5 - nth * 0.1], 'darkwood'))),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.6, { wood: 'darkwood', quilt: 'quilt' }),
      shelf(room.place, [1.2, 2.6], [room.half - 0.32, room.half - 0.01], 2, false),
      hung(room, 4.3, 2.2, 0.2, 5),
    ],
  },
  {
    name: "the alchemist's room",
    room: { deep: 5.8, wide: 5.4, tall: 3.3, windows: 1 },
    wear: { floor: 'paving', wall: 'panels', ceiling: 'beams', silk: [0.06, 0.13, 0.07], pattern: 'moons', cloth: [0.12, 0.24, 0.12], wood: [0.55, 0.5, 0.36], stone: [0.22, 0.24, 0.18], lamp: [0.62, 1, 0.42] },
    furnish: (room) => [
      still(room, 1.7, -1.6),
      ...[[2.6, 4], [4.1, 5.5]].map(([from, to]) => thing('shelf of bottles', room.place([from!, to!], [0, 2.3], [-room.half, -room.half + 0.3], 'darkwood', 'shades'), room.place([from! + 0.04, to! - 0.04], [0.06, 2.22], [-room.half + 0.29, -room.half + 0.312], 'bottles', 'soft'))),
      table(room.place, 1.9, 1.5, 1.8, 0.8),
      thing('open book', room.place(around(1.75, 0.5), [0.77, 0.82], around(1.5, 0.36), 'chart', 'soft')),
      vase(room.spot(2.4, 0.77, 1.4), 0.34, 'gem'),
      vase(room.spot(1.15, 0.77, 1.45), 0.22, 'pottery'),
      chair(room.place, 1.9, 0.75, 1),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.4, { wood: 'darkwood', quilt: 'velvet' }),
      hung(room, 2.2, 2.2, 0, 7),
      { lamps: [{ at: room.spot(1.7, 0.5, -1.05), power: 1.6 }] },
    ],
  },
  {
    name: 'the pearl room',
    room: { deep: 6, wide: 5.6, tall: 3.6, windows: 1 },
    wear: { floor: 'marble', wall: 'marble', ceiling: 'coffers', silk: [0.6, 0.52, 0.5], pattern: 'waves', cloth: [0.55, 0.32, 0.32], wood: [1.5, 1.35, 1.2], stone: [0.72, 0.63, 0.6], lamp: [1, 0.8, 0.68] },
    furnish: (room) => [
      shellBath(room, 1.9, -1.3),
      ...[[3.45, -room.half + 0.45], [5.5, -room.half + 0.45]].map(([ahead, aside]) => pillar(room.spot(ahead!, 0, aside!), room.tall, 'marble')),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.7, { wood: 'gilt', quilt: 'silk' }),
      couch(room.place, 1.9, room.half - 0.85, 1.4, -1),
      vase(room.spot(4.5, 0, -room.half + 0.45), 1.1, 'marble'),
      carpet(room, [3, 5.6], [-0.9, 0.6]),
      crown(room, 3, 2.5, 0.2, 0.5, 13),
    ],
  },
  {
    name: 'the golden room',
    room: { deep: 6.8, wide: 5.8, tall: 3.7, windows: 2 },
    wear: { floor: 'marble', wall: 'panels', ceiling: 'coffers', silk: [0.4, 0.23, 0.05], pattern: 'lozenges', cloth: [0.32, 0.05, 0.12], wood: [1.1, 0.72, 0.4], stone: [0.46, 0.36, 0.22], lamp: [1, 0.72, 0.36] },
    furnish: (room) => [
      { blocks: [room.place([4.3, 6.75], [0, 0.18], [room.half - 2, room.half], 'marble')] },
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.8, { wood: 'gilt', quilt: 'velvet' }),
      ...[1.3, 3.2].map((ahead) => couch(room.place, ahead, -1.4, 1.5, ahead < 2 ? -1 : 1)),
      table(room.place, 2.25, -1.4, 0.7, 1),
      vase(room.spot(2.25, 0.77, -1.4), 0.4, 'gilt'),
      ...[[0.45, room.half - 0.5], [5.9, -room.half + 0.5]].map(([ahead, aside]) => vase(room.spot(ahead!, 0, aside!), 0.8, 'gilt')),
      frame(room.place, [1.4, 3], [1.1, 2.4], -room.half, 'picture'),
      frame(room.place, [1.4, 3.4], [1.1, 2.4], room.half, 'picture'),
      carpet(room, [1.2, 6], [-0.6, 0.6]),
      crown(room, 3, 2.5, 0, 0.7, 15),
    ],
  },
  {
    name: 'the crystal grotto',
    room: { deep: 5.8, wide: 5.6, tall: 3.4, windows: 1 },
    wear: { floor: 'rock', wall: 'rock', ceiling: 'rock', silk: [0.12, 0.08, 0.2], pattern: 'waves', cloth: [0.18, 0.08, 0.3], wood: [0.5, 0.45, 0.6], stone: [0.17, 0.14, 0.2], lamp: [0.72, 0.52, 1] },
    furnish: (room) => [
      ...[[1.4, -2.25, 1.6], [2.4, -2.3, 0.9], [5.2, -2.2, 1.9], [1.2, 2.2, 1.2], [2.3, 2.3, 0.7]].map(([ahead, aside, tall]) => crystals(room, ahead!, aside!, tall!)),
      basin(room.place, [2.9, 4.5], [-room.half + 0.1, -1], 0.45, 'rock'),
      thing('bed of moss', room.place([3.5, 5.7], [0, 0.4], [room.half - 1.7, room.half], 'rock', 'shades'), room.place([3.55, 5.65], [0.4, 0.56], [room.half - 1.66, room.half - OFF], 'velvet', 'soft'), room.place([5.15, 5.6], [0.56, 0.7], [room.half - 1.4, room.half - 0.3], 'linen', 'soft')),
      carpet(room, [1.6, 4], [-0.7, 0.8]),
      { lamps: [{ at: room.spot(1.6, 1, -1.8), power: 4 }, { at: room.spot(5, 1.2, -1.75), power: 4 }, { at: room.spot(1.4, 0.9, 1.7), power: 2.6 }] },
      hung(room, 3.2, 2.4, 0.4, 2),
    ],
  },
  {
    name: 'the library',
    room: { deep: 6.4, wide: 7, tall: 3.7, windows: 0 },
    wear: { floor: 'parquet', wall: 'panels', ceiling: 'coffers', silk: [0.05, 0.13, 0.1], pattern: 'stripes', cloth: [0.07, 0.24, 0.16], wood: [0.8, 0.62, 0.45], stone: [0.35, 0.31, 0.25], lamp: [1, 0.68, 0.38] },
    furnish: (room) => [
      ...[-1, 1].flatMap((side) => [0.4, 3.3].map((ahead) => shelf(room.place, [ahead, ahead + 2.8], side < 0 ? [-room.half + 0.01, -room.half + 0.34] : [room.half - 0.34, room.half - 0.01], 3, side < 0))),
      ...[-2.05, 0.15].map((aside) => shelf(room.place, [0.02, 0.35], [aside, aside + 1.95], 3, true)),
      table(room.place, 3, 0, 1.9, 1),
      chair(room.place, 1.75, 0, -1),
      chair(room.place, 4.25, 0, 1),
      candle(room.spot(3.6, 0.77, 0.25)),
      thing('books', room.place(around(2.7, 0.32), [0.77, 0.83], around(-0.2, 0.24), 'quilt', 'soft')),
      ...[-1.9, 1.9].map((aside) => couch(room.place, 3.6, aside, 1, 1)),
      carpet(room, [1.2, 5], [-1.2, 1.2]),
      crown(room, 3, 2.5, 0, 0.6, 13),
    ],
  },
  {
    name: 'the dining hall',
    room: { deep: 7.2, wide: 6.6, tall: 3.7, windows: 0 },
    wear: { floor: 'chequer', wall: 'panels', ceiling: 'coffers', silk: [0.2, 0.04, 0.06], pattern: 'lozenges', cloth: [0.3, 0.05, 0.06], wood: [0.9, 0.7, 0.5], stone: [0.52, 0.44, 0.34], lamp: [1, 0.7, 0.4] },
    furnish: (room) => [
      ...[-1.6, 1.6].flatMap((aside) => [
        table(room.place, 3.4, aside, 4.6, 1),
        thing('table runner', room.place([1.2, 5.6], [0.77, 0.776], around(aside, 0.4), 'rug', 'soft')),
        ...[-0.8, 0.8].map((away) => bench(room.place, [1.3, 5.5], aside + away)),
        ...[1.7, 2.8, 3.9, 5].flatMap((ahead) => [-0.32, 0.32].map((away) => standing('plate', { turned: [{ at: room.spot(ahead, 0.776, aside + away), paint: 'marble', outline: [[0.06, 0], [0.1, 0.012], [0.125, 0.025], [0.09, 0.016], [0, 0.014]] }] }))),
        crown(room, 3.4, 2.2, aside, 0.5, 9),
      ]),
      ...[-1, 1].map((side) => frame(room.place, [2.4, 4.4], [1.2, 2.5], side * room.half, 'picture')),
      ...[-1, 1].map((side) => vase(room.spot(0.5, 0, side * (room.half - 0.5)), 1.2, 'gilt')),
      thing('sideboard', room.place([0.02, 0.6], [0, 0.95], [-1.5, 1.5], 'wood', 'shades'), room.place([0.02, 0.64], [0.95, 1], [-1.55, 1.55], 'marble', 'soft')),
    ],
  },
  {
    name: 'the baths',
    room: { deep: 7.6, wide: 7, tall: 3.7, windows: 0 },
    wear: { floor: 'mosaic', wall: 'mosaic', ceiling: 'stars', silk: [0.03, 0.16, 0.2], pattern: 'waves', cloth: [0.5, 0.5, 0.48], wood: [0.9, 0.8, 0.6], stone: [0.07, 0.36, 0.42], lamp: [0.86, 0.95, 0.86] },
    furnish: (room) => [
      basin(room.place, [1.2, 5.4], [-1.9, 1.9], 0.5, 'marble'),
      ...[0.7, 5.9].flatMap((ahead) => [-1, 1].map((side) => pillar(room.spot(ahead, 0, side * 2.5), room.tall, 'marble'))),
      ...[-1, 1].map((side) => bench(room.place, [1.8, 4.6], side * (room.half - 0.3))),
      ...[-1, 1].map((side) => plant(room.spot(7.1, 0, side * (room.half - 0.5)), 1.4)),
      ...[[2, -1], [2, 1], [4.7, -1], [4.7, 1]].map(([ahead, side]) => hung(room, ahead!, 2.4, side! * 1.2, 5)),
    ],
  },
];
