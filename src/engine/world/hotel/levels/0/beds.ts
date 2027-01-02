/** @central Level 0: the beds, with the head against the wall. */
import { bed, HOTEL_PIECES } from '../../hotel-pieces.ts';
import { type HotelMapping, piece } from '../../level-piece.ts';

const SINGLE = 1.15;

export const BEDS = [
  piece({ id: 'single bed', types: ['bed'], kilograms: 90, draws: ({ place }) => bed((along, ...rest) => place([-along[1], -along[0]], ...rest), HOTEL_PIECES.bed.long / 2, SINGLE / 2, SINGLE, { wood: 'darkwood', quilt: 'quilt' }) }),
] as const satisfies readonly HotelMapping[];
