/** @central The style of the painted house: warm wood, whitewashed walls and small dyed rooms. Each of its rooms is furnished from its own two pictures in assets/rooms, the gathering room through the levels (hotel-composed.ts), and the house itself is laid out from the two of its floor in assets/houses. A new room with pictures is added to the list, and it may come to stand in any free room of its size. */
import type { Colour, Wear } from './hotel-paints.ts';
import { composedRoom } from './hotel-composed.ts';
import { paintedRoom } from './hotel-painted.ts';
import type { HotelStyle, Theme } from './hotel-theme.ts';
import { GATHERING_ROOM } from './levels/1/gathering-room.ts';

const LAMP: Colour = [1, 0.74, 0.46];
const wearing = (wear: Pick<Wear, 'silk' | 'cloth' | 'pattern'> & Partial<Wear>): Wear => ({ floor: 'boards', wall: 'plaster', ceiling: 'beams', wood: [1, 0.76, 0.52], stone: [0.5, 0.45, 0.37], lamp: LAMP, ...wear });
const FRONT = { deep: 6, wide: 4.8, tall: 3.4, windows: 1 } as const;
const BACK = { deep: 4.8, wide: 4.8, tall: 3.3, windows: 0 } as const;

const ROOMS: readonly Theme[] = [
  { name: 'the plum bedroom', room: FRONT, wear: wearing({ wall: 'silk', silk: [0.22, 0.07, 0.2], pattern: 'moons', cloth: [0.3, 0.07, 0.24] }), furnish: paintedRoom('house-bedroom') },
  { name: 'the kitchen', room: FRONT, wear: wearing({ floor: 'chequer', silk: [0.5, 0.42, 0.28], pattern: 'stripes', cloth: [0.42, 0.14, 0.05] }), furnish: paintedRoom('house-kitchen') },
  { name: 'the study', room: BACK, wear: wearing({ floor: 'parquet', wall: 'panels', silk: [0.05, 0.14, 0.11], pattern: 'lozenges', cloth: [0.06, 0.22, 0.16] }), furnish: paintedRoom('house-study') },
  { name: 'the guest room', room: BACK, wear: wearing({ wall: 'silk', silk: [0.1, 0.2, 0.3], pattern: 'waves', cloth: [0.08, 0.2, 0.34] }), furnish: paintedRoom('house-guest') },
  { name: 'the fireside', room: BACK, wear: wearing({ wall: 'wood', silk: [0.3, 0.12, 0.05], pattern: 'flowers', cloth: [0.4, 0.12, 0.05] }), furnish: paintedRoom('house-fireside') },
  { name: 'the gathering room', room: { deep: GATHERING_ROOM.deep, wide: GATHERING_ROOM.wide, tall: GATHERING_ROOM.tall, windows: 0 }, wear: wearing({ wall: 'silk', silk: [0.36, 0.15, 0.06], pattern: 'flowers', cloth: [0.05, 0.19, 0.22] }), furnish: composedRoom('the gathering room') },
];

export const HOUSE_STYLE: HotelStyle = {
  hall: { wear: wearing({ silk: [0.42, 0.32, 0.18], pattern: 'flowers', cloth: [0.34, 0.1, 0.05] }), furnish: paintedRoom('house-hall') },
  storeys: [{ silk: [0.4, 0.3, 0.17], cloth: [0.34, 0.1, 0.05], pattern: 'flowers' }],
  passages: { floor: 'runner', wall: 'plaster', ceiling: 'beams', wood: [1, 0.76, 0.52], stone: [0.5, 0.45, 0.37], lamp: LAMP },
  rooms: ROOMS,
};
