/** @central The hotels as they were grown in the walls of the rift: for each its cells, the doorways between them, the windows cut through to the open air, and how a spot of the rift is told in its own measures. */
import { type Burrow, type BurrowRecipe, type BurrowSeen, type Cell, OUTSIDE, sightIn } from '../burrow/index.ts';
import { HOTEL_GROWN } from './hotel-grown.ts';
import { HOTEL_NAMES, HOTEL_SITES, type HotelName, type HotelPlacing, type HotelSite, placingOf, recipeOf } from './hotel-measures.ts';

export interface HotelPlan extends Burrow, HotelPlacing {
  readonly name: HotelName;
  readonly site: HotelSite;
  readonly recipe: BurrowRecipe;
  readonly cellNamed: (name: string) => Cell;
  readonly seenFrom: (...look: Parameters<ReturnType<typeof sightIn>>) => BurrowSeen;
}

function planOf(name: HotelName): HotelPlan {
  const burrow: Burrow = HOTEL_GROWN[name];
  const cells = new Map(burrow.cells.map((cell) => [cell.name, cell]));
  return {
    ...burrow,
    ...placingOf(name),
    name,
    site: HOTEL_SITES[name],
    recipe: recipeOf(name),
    cellNamed: (cell) => {
      const found = cells.get(cell);
      if (!found) throw new Error(`the hotel ${name} has no ${cell}`);
      return found;
    },
    seenFrom: sightIn(burrow),
  };
}

export const HOTEL_PLANS: readonly HotelPlan[] = HOTEL_NAMES.map(planOf);

export const gatesOf = ({ doorways }: Burrow): Burrow['doorways'] => doorways.filter(({ from, closes }) => from === OUTSIDE && closes === 'door');
