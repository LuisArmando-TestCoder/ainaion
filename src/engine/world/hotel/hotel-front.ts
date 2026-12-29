/** @central The front door of the hotel, all that is built of it outside: a wall of cut stone that fills the back of its little cave, a paved step before it, and two lanterns. */
import { block, OUTSIDE, walled } from '../burrow/index.ts';
import { HOTEL, HOTEL_RECIPE } from './hotel-measures.ts';
import { type Furnished, lantern, type Solid, together } from './hotel-pieces.ts';
import { HOTEL_DOORWAYS } from './hotel-plan.ts';

const { half, from, to, paved, lanterns } = HOTEL.porch;
const GATES = HOTEL_DOORWAYS.filter(({ from: name, closes }) => name === OUTSIDE && closes === 'door');

export const HOTEL_FRONT: readonly Solid[] = [
  ...walled(block([0, HOTEL_RECIPE.hall.front], [from, to], [-half, half]), GATES, 2).map((each): Solid => ({ ...each, paint: 'ashlar' })),
  { ...block([-paved.out, 0], [-paved.thick, 0], [-paved.half, paved.half]), paint: 'marble' },
];

export const FRONT_FURNISHED: Furnished = together([-1, 1].flatMap((side) => [
  lantern([-lanterns.out, lanterns.up, side * lanterns.aside], 0.3, 5),
  { blocks: [{ ...block([-lanterns.out, 0], [lanterns.up + 0.27, lanterns.up + 0.33], [side * lanterns.aside - 0.03, side * lanterns.aside + 0.03]), paint: 'brass', isSoft: true }] },
]));
