/** @central Level 0: the seats. Each has before it the floor one needs to step in and sit down. */
import { chair, couch, HOTEL_PIECES } from '../../hotel-pieces.ts';
import { cushion } from '../../hotel-theme.ts';
import { type HotelMapping, piece, seat } from '../../level-piece.ts';

const { chair: CHAIR, couch: COUCH } = HOTEL_PIECES;
const PILE = { wide: 0.55, tall: 0.14 } as const;
const KNEELING = { wide: 0.5, tall: 0.09, before: 0.15 } as const;

const couchOf = (id: string, wide: number): HotelMapping => seat({ id, types: ['couch'], out: [COUCH.deep / 2, wide / 2], tall: 1.1, draws: ({ place }) => couch(place, 0, 0, wide, -1) });

export const SEATS = [
  seat({ id: 'chair', types: ['chair'], out: [CHAIR.seat[0] / 2 + 0.01, CHAIR.seat[1] / 2], tall: 1.1, draws: ({ place }) => chair(place, 0, 0, [1, 0]) }),
  seat({ id: 'cushion', out: [PILE.wide / 2, PILE.wide / 2], tall: 1.1, draws: ({ place }) => cushion(place, 0, 0, [PILE.wide, PILE.tall], [1, 0], 'velvet') }),
  couchOf('armchair', 1),
  couchOf('couch', 1.4),
  couchOf('long couch', 1.8),
  piece({ id: 'kneeling cushion', types: ['kneeling cushion'], kilograms: 2, before: KNEELING.before, draws: ({ place }) => cushion(place, 0, 0, [KNEELING.wide, KNEELING.tall], [1, 0], 'velvet') }),
] as const satisfies readonly HotelMapping[];
