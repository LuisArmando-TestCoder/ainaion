/** @central The front door of a hotel, all that is built of it outside: a wall of cut stone that fills the back of its little cave, a paved step before it, and two lanterns. */
import { block, walled } from '../burrow/index.ts';
import { HOTEL, type HotelSpot } from './hotel-measures.ts';
import { type Furnished, lantern, type Solid, together } from './hotel-pieces.ts';
import { gatesOf, type HotelPlan } from './hotel-plan.ts';

const { half, from, to, paved, lanterns } = HOTEL.porch;

export interface HotelFront {
  readonly built: readonly Solid[];
  readonly furnished: Furnished;
}

const FURNISHED: Furnished = together([-1, 1].flatMap((side) => [
  lantern([-lanterns.out, lanterns.up, side * lanterns.aside], 0.3, 5),
  { blocks: [{ ...block([-lanterns.out, 0], [lanterns.up + 0.27, lanterns.up + 0.33], [side * lanterns.aside - 0.03, side * lanterns.aside + 0.03]), paint: 'brass', isSoft: true }] },
]));

export const frontOf = (plan: HotelPlan): HotelFront => ({
  built: [
    ...walled(block([0, plan.recipe.hall.front], [from, to], [-half, half]), gatesOf(plan), 2).map((each): Solid => ({ ...each, paint: 'ashlar' })),
    { ...block([-paved.out, 0], [-paved.thick, 0], [-paved.half, paved.half]), paint: 'marble' },
  ],
  furnished: FURNISHED,
});

export function isPaved({ inHotel }: HotelPlan, spot: HotelSpot, wider: number): boolean {
  const [ahead, up, aside] = inHotel(spot);
  return ahead > -paved.out - wider && ahead < to && Math.abs(aside) < paved.half + wider && Math.abs(up) < paved.reach;
}
