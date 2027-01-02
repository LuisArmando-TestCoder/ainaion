/** @central Level 0: the small things that stand on a table and that a hand takes up. */
import { SMALL_THING } from '../../../../mappings/levels/index.ts';
import { OPEN_SIZE, SHUT_SIZE } from '../../../cave/book-measures.ts';
import { candle, vase } from '../../hotel-pieces.ts';
import { loaf, openBook, pileOfBooks, plate } from '../../hotel-trinkets.ts';
import { teacup, teapot } from '../../hotel-wonders.ts';
import { type Draws, type HotelMapping, piece } from '../../level-piece.ts';

const small = (id: string, out: readonly [number, number], draws: Draws): HotelMapping => piece({ id, types: [SMALL_THING], kilograms: 2, out, tall: 0.5, draws });

export const PAINTED_TABLE_THINGS = [
  small('candle', [0.07, 0.07], ({ spot }) => candle(spot(0, 0, 0))),
  small('books', [SHUT_SIZE.tall / 2, SHUT_SIZE.deep / 2], ({ place }) => pileOfBooks(place, [0, 0, 0], ['quilt', 'velvet'])),
  small('open book', [OPEN_SIZE.long / 2, OPEN_SIZE.tall / 2], (room) => openBook(room, [0, 0, 0])),
  small('table vase', [0.16, 0.16], ({ spot }) => vase(spot(0, 0, 0), 0.28, 'pottery')),
] as const;

export const TABLE_THINGS = [
  ...PAINTED_TABLE_THINGS,
  small('loaf', [0.12, 0.12], ({ spot }) => loaf(spot(0, 0, 0), 0.1)),
  piece({ id: 'plate', types: ['plate'], kilograms: 0.4, isRound: true, draws: ({ spot }) => plate(spot(0, 0, 0)) }),
  piece({ id: 'cup', types: ['cup'], kilograms: 0.3, isRound: true, draws: ({ spot }) => teacup(spot(0, 0, 0)) }),
  piece({ id: 'teapot', types: ['teapot'], kilograms: 1.4, draws: (room) => teapot(room, [0, 0, 0]) }),
] as const satisfies readonly HotelMapping[];
