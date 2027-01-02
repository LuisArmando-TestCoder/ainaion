/** @central Level 0: what stands against a wall or hangs on one. Its back is to the wall and it looks ahead, into the room. */
import { around } from '../../../burrow/index.ts';
import { frame, hearth, shelf } from '../../hotel-pieces.ts';
import { facingAhead, type HotelMapping, piece } from '../../level-piece.ts';

const SHELF = { deep: 0.34, tall: 2.88, low: 1.75 } as const;
const HEARTH = { wall: 0.8, power: 9 } as const;
const FRAME = { thick: 0.01, wall: -0.01 } as const;

const shelfOf = (id: string, types: readonly string[], long: number, tall: number, holds: 'books' | 'bottles' = 'books'): HotelMapping => piece({ id, types, kilograms: 90, draws: ({ place }) => shelf(place, around(0, SHELF.deep), around(0, long), tall, true, holds) });
const pictureOf = (id: string, wide: number, high: number): HotelMapping => piece({ id, types: ['picture'], kilograms: 4, out: [FRAME.thick / 2, wide / 2], draws: facingAhead(({ place }) => frame((along, up, out, ...paint) => place(along, up, [out[0] + FRAME.thick / 2, out[1] + FRAME.thick / 2], ...paint), around(0, wide), [0, high], FRAME.wall, 'picture')) });

export const ALONG_WALLS = [
  shelfOf('tall bookshelf', ['tall shelf'], 1.7, SHELF.tall),
  shelfOf('low bookshelf', ['low shelf'], 0.72, SHELF.low),
  shelfOf('shelf of jars', ['low shelf'], 0.72, SHELF.low, 'bottles'),
  piece({ id: 'hearth', types: ['fire'], kilograms: 900, draws: facingAhead((room) => hearth(room, 0, -HEARTH.wall, HEARTH.power)) }),
  pictureOf('wide picture', 1.2, 0.75),
  pictureOf('tall picture', 0.6, 0.8),
  pictureOf('small picture', 0.7, 0.55),
] as const satisfies readonly HotelMapping[];
