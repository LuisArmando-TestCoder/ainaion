/** @central The style of the second hotel: a hall like a palm court round a fountain, storeys in the dyes of a morning by the sea, and rooms that each tell a story. Add a room by adding it to the list, and `node scripts/grow-hotel.mjs` finds it a place. */
import { around } from '../burrow/index.ts';
import { balloonBed, barrel, beacon, carousel, clockwork, easel, honeycomb, loom, lotusPond, mushroom, organ, range, tent, whaleRib } from './dawn-wonders.ts';
import type { Colour } from './hotel-paints.ts';
import { bed, bench, candle, carpetOf, chair, chandelier, couch, frame, HOTEL_PIECES, lantern, pillar, plant, type Room, shelf, standing, table, vase } from './hotel-pieces.ts';
import { carpet, crown, cushion, type HotelStyle, hung, OFF, taking, type Theme, thing } from './hotel-theme.ts';
import { alarmClock, boat, foldingScreen, keyRack, loaves, mantelClock, openBook, sack, stacked, stool } from './hotel-trinkets.ts';
import { drawnUp, laysOn, liesOn } from './hotel-uses.ts';
import { fountain } from './hotel-wonders.ts';

const CHAIR = HOTEL_PIECES.chair.seat[0];
const LAMP: Colour = [1, 0.78, 0.5];

const hallThings = (room: Room): ReturnType<Theme['furnish']> => {
  const { place, spot, deep, half, tall } = room;
  return [
    chandelier(spot(4, 4.6, 0), 1.3, tall - 4.6, 26),
    fountain(room, 4.1, -half + 1.9),
    ...[1.6, 6.6].flatMap((ahead) => [-1, 1].map((side) => pillar(spot(ahead, 0, side * (half - 0.5)), tall, 'marble'))),
    ...[-1, 1].map((side) => lantern(spot(deep - 0.7, 2.4, side * 2.6), 0.2, 5)),
    standing('reception', { blocks: [place([5, 7.4], [0, 1.05], [half - 1.75, half - 1.15], 'mosaic', 'shades'), place([4.92, 7.48], [1.05, 1.12], [half - 1.83, half - 1.09], 'marble', 'soft')], accepts: [laysOn(place, { ahead: [4.92, 7.48], aside: [half - 1.83, half - 1.09], tall: 1.12 })] }),
    openBook(room, [6.1, 1.12, half - 1.45], [0.4, 0.3], 'guest book'),
    vase(spot(5.4, 1.12, half - 1.4), 0.5, 'gem'),
    keyRack(room, [5.05, 1.35, half], [6, 6]),
    couch(place, 2.2, -half + 2.6, 1.4, -1, 'silk'),
    couch(place, 6, -half + 2.6, 1.4, 1, 'silk'),
    ...[0.6, 2.9, 5.3].map((ahead) => plant(spot(ahead, 0, -half + 0.5), 2.6)),
    plant(spot(0.6, 0, half - 0.6), 2.6),
    { blocks: [carpetOf(place, [0.4, deep - 0.3], [-1, 1])] },
  ];
};

const ROOMS: readonly Theme[] = [
  {
    name: 'the lighthouse room',
    room: { deep: 6.4, wide: 5.8, tall: 3.6, windows: 1 },
    wear: { floor: 'boards', wall: 'plaster', ceiling: 'beams', silk: [0.1, 0.2, 0.32], pattern: 'waves', cloth: [0.42, 0.06, 0.05], wood: [1.2, 1.15, 1.05], stone: [0.5, 0.5, 0.48], lamp: [1, 0.86, 0.6] },
    furnish: (room) => [
      beacon(room, 2, -0.9),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.7, { wood: 'wood', quilt: 'quilt' }),
      couch(room.place, 3.6, room.half - 1, 1.5, 1),
      shelf(room.place, [3.6, 5.2], [-room.half + 0.01, -room.half + 0.32], 2, true),
      frame(room.place, [0.9, 2.3], [1.1, 2.2], room.half, 'chart', 'wood'),
      hung(room, 4.6, 2.4, -0.4, 5),
    ],
  },
  {
    name: 'the clockmaker\'s room',
    room: { deep: 6.6, wide: 5.6, tall: 3.4, windows: 1 },
    wear: { floor: 'parquet', wall: 'panels', ceiling: 'coffers', silk: [0.11, 0.17, 0.16], pattern: 'lozenges', cloth: [0.1, 0.26, 0.24], wood: [0.72, 0.5, 0.36], stone: [0.36, 0.33, 0.27], lamp: [1, 0.7, 0.36] },
    furnish: (room) => [
      clockwork(room, 2.7, -room.half),
      table(room.place, 2.4, 1.4, 1.7, 0.8),
      chair(room.place, 2.4, drawnUp(1, -1, CHAIR), [0, 1]),
      mantelClock(room, [2, 0.77, 1.55], 0.35),
      alarmClock(room, [2.5, 0.77, 1.6], 0.18),
      candle(room.spot(2.95, 0.77, 1.35)),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.5, { wood: 'darkwood', quilt: 'velvet' }),
      carpet(room, [1.2, 4], [-1.6, 0.3]),
      crown(room, 3.4, 2.4, -0.4, 0.5, 13),
    ],
  },
  {
    name: "the painter's studio",
    room: { deep: 6.6, wide: 6, tall: 3.7, windows: 2 },
    wear: { floor: 'boards', wall: 'plaster', ceiling: 'beams', silk: [0.5, 0.42, 0.3], pattern: 'stripes', cloth: [0.12, 0.2, 0.42], wood: [1, 0.86, 0.66], stone: [0.46, 0.43, 0.38], lamp: [1, 0.88, 0.72] },
    furnish: (room) => [
      ...[[1.7, -1.7], [3.2, -0.4], [1.8, 1.2]].map(([ahead, aside]) => easel(room, ahead!, aside!)),
      ...[[0.8, 1.9], [2.5, 3.7]].map(([from, to]) => frame(room.place, [from!, to!], [1.3, 2.5], room.half, 'picture', 'wood')),
      ...[[2.6, 3.9], [4.2, 5]].map(([from, to]) => frame(room.place, [from!, to!], [1.2, 2.2], -room.half, 'picture', 'wood')),
      table(room.place, 4.7, -room.half + 0.5, 1.6, 0.8),
      ...([[4.15, 'gem'], [4.7, 'pottery'], [5.25, 'gilt']] as const).map(([ahead, paint]) => vase(room.spot(ahead, 0.77, -room.half + 0.5), 0.26, paint)),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.5, { wood: 'wood', quilt: 'linen' }),
      ...[[2.4, 0.2], [4.6, -0.6]].map(([ahead, aside]) => hung(room, ahead!, 2.6, aside!, 7)),
    ],
  },
  {
    name: 'the belly of the whale',
    room: { deep: 7, wide: 6, tall: 3.7, windows: 1 },
    wear: { floor: 'boards', wall: 'velvet', ceiling: 'rock', silk: [0.1, 0.06, 0.1], pattern: 'waves', cloth: [0.2, 0.05, 0.08], wood: [0.6, 0.6, 0.66], stone: [0.16, 0.08, 0.1], lamp: [1, 0.56, 0.4] },
    furnish: (room) => [
      ...[1.1, 2.4, 3.7, 5, 6.3].map((ahead) => whaleRib(room, ahead)),
      boat(room, 3.7, 1.1),
      barrel(room, 2.7, -1.6, 0.9),
      candle(room.spot(2.7, 0.9, -1.6)),
      taking(thing('raft table', room.place([3.6, 4.6], [0.3, 0.38], around(-1.2, 0.9), 'wood', 'shades'), room.place([3.7, 4.5], [0, 0.3], around(-1.2, 0.7), 'darkwood')), laysOn(room.place, { ahead: [3.6, 4.6], aside: around(-1.2, 0.9), tall: 0.38 })),
      lantern(room.spot(1.75, 2, -0.3), 1.1, 6),
      lantern(room.spot(4.35, 2, -0.3), 1.1, 6),
    ],
  },
  {
    name: 'the mushroom hollow',
    room: { deep: 6.2, wide: 5.8, tall: 3.5, windows: 1 },
    wear: { floor: 'rock', wall: 'rock', ceiling: 'rock', silk: [0.05, 0.3, 0.42], pattern: 'moons', cloth: [0.05, 0.3, 0.34], wood: [0.5, 0.62, 0.5], stone: [0.09, 0.15, 0.1], lamp: [0.3, 0.95, 0.85] },
    furnish: (room) => [
      mushroom(room, 3, -1.75, 2.6, 7),
      mushroom(room, 1.2, -2.05, 1.45, 3),
      mushroom(room, 5.3, -1.95, 1.9, 4),
      mushroom(room, 1.5, 1.9, 1.7, 4),
      ...[[0.8, -1.1], [1.9, -0.35], [3.9, -0.3], [2.9, 0.1], [0.75, 0.75]].map(([ahead, aside], nth) => mushroom(room, ahead!, aside!, 0.42 + 0.1 * (nth % 4))),
      taking(thing('bed of fern', room.place([3.9, 6.1], [0, 0.4], [room.half - 1.75, room.half], 'rock', 'shades'), room.place([3.95, 6.05], [0.4, 0.56], [room.half - 1.71, room.half - OFF], 'velvet', 'soft'), room.place([5.5, 6], [0.56, 0.7], [room.half - 1.45, room.half - 0.3], 'linen', 'soft')), liesOn(room.place, { ahead: [3.95, 6.05], aside: [room.half - 1.75, room.half], tall: 0.56 })),
    ],
  },
  {
    name: 'the honey room',
    room: { deep: 6, wide: 5.6, tall: 3.4, windows: 1 },
    wear: { floor: 'mosaic', wall: 'silk', ceiling: 'coffers', silk: [0.46, 0.27, 0.05], pattern: 'lozenges', cloth: [0.5, 0.3, 0.04], wood: [1.2, 0.85, 0.45], stone: [0.52, 0.34, 0.12], lamp: [1, 0.66, 0.2] },
    furnish: (room) => [
      honeycomb(room, 1.6, -room.half),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.6, { wood: 'gilt', quilt: 'velvet' }),
      table(room.place, 2, 1.3, 1.1, 0.9),
      ...[1.72, 2.28].map((ahead) => vase(room.spot(ahead, 0.77, 1.3), 0.32, 'gem')),
      chair(room.place, 2, drawnUp(0.85, -1, CHAIR), [0, 1]),
      couch(room.place, 4.9, -1.5, 1.5, 1),
      carpet(room, [1.2, 4.2], [-1.5, 0.2]),
      ...[[1.8, -0.7], [3.6, 0.1]].map(([ahead, aside]) => hung(room, ahead!, 2.3, aside!, 6)),
    ],
  },
  {
    name: "the weaver's room",
    room: { deep: 6.4, wide: 6.2, tall: 3.3, windows: 1 },
    wear: { floor: 'tatami', wall: 'silk', ceiling: 'beams', silk: [0.36, 0.12, 0.16], pattern: 'flowers', cloth: [0.46, 0.13, 0.2], wood: [1.1, 0.8, 0.6], stone: [0.42, 0.34, 0.32], lamp: [1, 0.74, 0.56] },
    furnish: (room) => [
      loom(room, 2.1, -1.3),
      stool(room, drawnUp(1.25, -1, 0.36), -1.3),
      stacked('rolls of cloth', room, { ahead: [3.4, 4.8], wall: -room.half + 0.02, girth: 0.078, paints: ['velvet', 'linen', 'silk', 'quilt', 'velvet', 'silk'], core: 'wood' }),
      ...[0.9, 1.9].map((ahead) => thing('hanging', room.place(around(ahead, 0.8), [0.9, 2.8], [room.half - 0.05, room.half], 'rug', 'soft'), room.place(around(ahead, 0.9), [2.8, 2.85], [room.half - 0.08, room.half], 'gilt', 'soft'))),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.7, { wood: 'wood', quilt: 'silk' }),
      ...[[2.2, 0.9], [3, 0.5]].map(([ahead, aside]) => cushion(room.place, ahead!, aside!, [0.5, 0.12], [0, -1], 'silk')),
      ...[[2.6, -0.1], [4.6, -1]].map(([ahead, aside]) => hung(room, ahead!, 2.3, aside!, 6)),
    ],
  },
  {
    name: 'the balloon room',
    room: { deep: 6.4, wide: 6, tall: 3.7, windows: 2 },
    wear: { floor: 'boards', wall: 'silk', ceiling: 'plaster', silk: [0.24, 0.42, 0.56], pattern: 'waves', cloth: [0.62, 0.14, 0.06], wood: [1.25, 0.95, 0.62], stone: [0.5, 0.5, 0.5], lamp: [1, 0.82, 0.55] },
    furnish: (room) => [
      balloonBed(room, 4.6, room.half - 1.35),
      table(room.place, 1.7, -1.5, 1.4, 1),
      thing('flight plan', room.place(around(1.7, 1.1), [0.77, 0.776], around(-1.5, 0.75), 'chart', 'soft')),
      chair(room.place, drawnUp(2.4, 1, CHAIR), -1.5, [-1, 0]),
      ...[1.1, 1.7].map((ahead) => sack(room, ahead, room.half - 0.4)),
      frame(room.place, [3, 4.8], [1.1, 2.2], -room.half, 'picture', 'wood'),
      couch(room.place, 5.2, -room.half + 1.1, 1.4, 1),
      hung(room, 2, 2.4, -0.4, 7),
    ],
  },
  {
    name: 'the carousel room',
    room: { deep: 7, wide: 6.2, tall: 3.7, windows: 1 },
    wear: { floor: 'chequer', wall: 'silk', ceiling: 'coffers', silk: [0.56, 0.32, 0.34], pattern: 'stripes', cloth: [0.5, 0.06, 0.14], wood: [1.4, 1.1, 0.85], stone: [0.66, 0.54, 0.5], lamp: [1, 0.74, 0.5] },
    furnish: (room) => [
      carousel(room, 2.6, -1.2),
      bed(room.place, room.deep - 0.1, room.half - OFF, 1.5, { wood: 'gilt', quilt: 'quilt' }),
      ...([[1.2, 0.4, 'velvet'], [1.75, 0.34, 'gilt'], [1.25, 0.26, 'lacquer']] as const).map(([ahead, size, paint], nth) => thing('toy block', room.place(around(ahead, size), nth === 2 ? [0.4, 0.66] : [0, size], around(room.half - 0.6, size), paint, nth === 2 ? 'soft' : 'solid'))),
      frame(room.place, [2.6, 4], [1.1, 2.2], room.half, 'picture'),
      couch(room.place, 5.6, -room.half + 1.1, 1.5, 1),
      hung(room, 4.8, 2.5, 0.2, 5),
    ],
  },
  {
    name: 'the desert tent',
    room: { deep: 6.2, wide: 6, tall: 3.4, windows: 1 },
    wear: { floor: 'paving', wall: 'silk', ceiling: 'plaster', silk: [0.4, 0.17, 0.06], pattern: 'moons', cloth: [0.12, 0.12, 0.34], wood: [0.9, 0.6, 0.4], stone: [0.6, 0.44, 0.26], lamp: [1, 0.55, 0.22] },
    furnish: (room) => [
      tent(room, 0.9),
      carpet(room, [1.1, 5.8], [-2.4, 0.6]),
      taking(thing('low table', room.place(around(2.7, 1), [0.26, 0.33], around(-0.9, 1), 'gilt', 'shades'), room.place(around(2.7, 0.7), [0, 0.26], around(-0.9, 0.7), 'darkwood', 'soft')), laysOn(room.place, { ahead: around(2.7, 1), aside: around(-0.9, 1), tall: 0.33 })),
      vase(room.spot(2.85, 0.33, -0.7), 0.42, 'brass'),
      ...([[1.8, -0.9, [1, 0]], [3.6, -0.9, [-1, 0]], [2.7, -1.9, [0, 1]], [2.7, 0.1, [0, -1]], [4.5, -2.4, [-1, 0]], [1.4, -2.4, [1, 0]]] as const).map(([ahead, aside, looks], nth) => cushion(room.place, ahead, aside, [0.55, 0.16], looks, nth % 2 ? 'velvet' : 'silk')),
      taking(thing('divan', room.place([3.7, 6.1], [0, 0.34], [room.half - 1.6, room.half - OFF], 'rug', 'shades'), room.place([3.75, 6.05], [0.34, 0.5], [room.half - 1.55, room.half - OFF], 'velvet', 'soft'), room.place([5.6, 6], [0.5, 0.72], [room.half - 1.4, room.half - 0.3], 'silk', 'soft')), liesOn(room.place, { ahead: [3.75, 6.05], aside: [room.half - 1.6, room.half], tall: 0.5 })),
      ...[[1.7, 1.3], [3.7, -0.3]].map(([ahead, aside]) => lantern(room.spot(ahead!, 1.9, aside!), 0.75, 6)),
      lantern(room.spot(5.2, 1.8, -1.6), 0.7, 4),
    ],
  },
  {
    name: 'the lotus room',
    room: { deep: 6.6, wide: 6, tall: 3.6, windows: 1 },
    wear: { floor: 'mosaic', wall: 'shoji', ceiling: 'beams', silk: [0.5, 0.3, 0.36], pattern: 'flowers', cloth: [0.62, 0.22, 0.32], wood: [0.5, 0.36, 0.3], stone: [0.3, 0.46, 0.4], lamp: [1, 0.8, 0.7] },
    furnish: (room) => [
      lotusPond(room, [1, 4.1], [-room.half + 0.3, 0.6]),
      taking(thing('futon', room.place([4.1, 6.3], [0, 0.14], [room.half - 1.6, room.half - 0.1], 'darkwood', 'shades'), room.place([4.12, 6.28], [0.14, 0.3], [room.half - 1.59, room.half - 0.11], 'linen', 'soft'), room.place([4.11, 5.7], [0.22, 0.33], [room.half - 1.61, room.half - 0.09], 'silk', 'soft')), liesOn(room.place, { ahead: [4.1, 6.3], aside: [room.half - 1.6, room.half - 0.1], tall: 0.32 })),
      foldingScreen(room, 2.1, room.half - 0.25),
      bench(room.place, [4.7, 6.2], -room.half + 0.4, 1),
      vase(room.spot(1.1, 0, room.half - 0.6), 0.9, 'marble'),
      ...[[2.5, 1.3], [4.9, -0.9]].map(([ahead, aside]) => hung(room, ahead!, 2.3, aside!, 6)),
    ],
  },
  {
    name: 'the great kitchen',
    room: { deep: 7.2, wide: 6.8, tall: 3.6, windows: 0 },
    wear: { floor: 'paving', wall: 'masonry', ceiling: 'beams', silk: [0.5, 0.44, 0.34], pattern: 'stripes', cloth: [0.1, 0.24, 0.36], wood: [1, 0.76, 0.5], stone: [0.08, 0.24, 0.4], lamp: [1, 0.72, 0.42] },
    furnish: (room) => [
      range(room, [1.6, 4.8]),
      table(room.place, 3.2, 0.6, 3.4, 1.2),
      ...([[1.9, 0.5, 'pottery'], [2.7, 0.3, 'brass'], [4.4, 0.3, 'marble']] as const).map(([ahead, aside, paint]) => vase(room.spot(ahead, 0.77, aside), 0.34, paint)),
      loaves(room, [3.5, 0.77, 0.3]),
      ...[0.6, 2.2].map((ahead) => shelf(room.place, [ahead, ahead + 1.4], [room.half - 0.34, room.half - 0.01], 2.2, false)),
      barrel(room, 4.6, room.half - 0.55),
      barrel(room, 5.5, room.half - 0.55, 0.9),
      ...[2, 4.3].map((ahead) => hung(room, ahead, 2.1, 0.6, 8)),
    ],
  },
  {
    name: 'the wine cellar',
    room: { deep: 6.8, wide: 6, tall: 3.4, windows: 0 },
    wear: { floor: 'paving', wall: 'rock', ceiling: 'rock', silk: [0.2, 0.05, 0.1], pattern: 'lozenges', cloth: [0.28, 0.03, 0.09], wood: [0.8, 0.54, 0.38], stone: [0.2, 0.17, 0.17], lamp: [1, 0.52, 0.26] },
    furnish: (room) => [
      ...[0.9, 2.1, 3.3, 4.5].map((ahead) => barrel(room, ahead, -room.half + 0.7, 1.5)),
      ...[[0.4, 1.9], [2.1, 3.6]].map(([from, to]) => shelf(room.place, [from!, to!], [room.half - 0.31, room.half - 0.01], 2.2, false, 'bottles')),
      barrel(room, 2.6, 0.5, 0.95),
      candle(room.spot(2.6, 0.95, 0.5)),
      ...([-1, 1] as const).map((way) => chair(room.place, drawnUp(2.6 + way * 0.35, way, CHAIR), 0.5, [way === 1 ? -1 : 1, 0])),
      ...[2, 4.4].map((ahead) => hung(room, ahead, 2.3, -0.4, 6)),
    ],
  },
  {
    name: 'the ballroom',
    room: { deep: 7.6, wide: 7, tall: 3.8, windows: 0 },
    wear: { floor: 'parquet', wall: 'marble', ceiling: 'stars', silk: [0.12, 0.26, 0.4], pattern: 'stripes', cloth: [0.1, 0.26, 0.44], wood: [1.3, 1, 0.7], stone: [0.6, 0.62, 0.64], lamp: [1, 0.84, 0.62] },
    furnish: (room) => [
      organ(room, 0.42, 0),
      ...[2.4, 5.6].flatMap((ahead) => [-1, 1].map((side) => pillar(room.spot(ahead, 0, side * (room.half - 0.45)), room.tall, 'marble'))),
      ...[-1, 1].map((side) => couch(room.place, 0.7, side * (room.half - 0.9), 1.3, -1, 'silk')),
      ...([-1, 1] as const).map((side) => bench(room.place, [3.1, 4.9], side * (room.half - 0.3), side === 1 ? -1 : 1)),
      crown(room, 2.8, 2.5, 0, 0.7, 12),
      crown(room, 5.4, 2.5, 0, 0.7, 12),
    ],
  },
];

export const DAWN_STYLE: HotelStyle = {
  hall: { wear: { floor: 'mosaic', wall: 'marble', ceiling: 'stars', silk: [0.06, 0.24, 0.26], pattern: 'waves', cloth: [0.05, 0.28, 0.3], wood: [1.1, 0.85, 0.6], stone: [0.62, 0.55, 0.46], lamp: LAMP }, furnish: hallThings },
  storeys: [
    { silk: [0.05, 0.2, 0.22], cloth: [0.05, 0.28, 0.3], pattern: 'waves' },
    { silk: [0.42, 0.2, 0.13], cloth: [0.5, 0.18, 0.1], pattern: 'flowers' },
    { silk: [0.16, 0.26, 0.4], cloth: [0.12, 0.22, 0.42], pattern: 'moons' },
    { silk: [0.42, 0.34, 0.16], cloth: [0.44, 0.3, 0.06], pattern: 'lozenges' },
    { silk: [0.34, 0.18, 0.28], cloth: [0.4, 0.14, 0.28], pattern: 'stripes' },
  ],
  passages: { floor: 'runner', wall: 'silk', ceiling: 'coffers', wood: [1.1, 0.88, 0.64], stone: [0.55, 0.49, 0.4], lamp: LAMP },
  rooms: ROOMS,
};
