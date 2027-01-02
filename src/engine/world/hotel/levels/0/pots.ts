/** @central Level 0: what grows or stands in a pot on the floor. */
import { plant, vase } from '../../hotel-pieces.ts';
import { type Draws, type HotelMapping, piece } from '../../level-piece.ts';

const pot = (id: string, half: number, draws: Draws): HotelMapping => piece({ id, types: ['pot'], kilograms: 30, out: [half, half], tall: 1.9, draws });

export const POTS = [
  pot('plant', 0.24, ({ spot }) => plant(spot(0, 0, 0), 1.5)),
  pot('young plant', 0.24, ({ spot }) => plant(spot(0, 0, 0), 0.9)),
  pot('floor vase', 0.25, ({ spot }) => vase(spot(0, 0, 0), 0.9, 'pottery')),
] as const satisfies readonly HotelMapping[];
