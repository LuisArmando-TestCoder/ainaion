/** @central The hotel as it was grown in this wall of the rift: its cells, the doorways between them, and the windows cut through to the open air. */
import { type Burrow, type BurrowWindow, type Cell, type Doorway, sightIn } from '../burrow/index.ts';
import { HOTEL_GROWN } from './hotel-grown.ts';

export const HOTEL_BURROW: Burrow = HOTEL_GROWN;
export const HOTEL_CELLS: readonly Cell[] = HOTEL_BURROW.cells;
export const HOTEL_DOORWAYS: readonly Doorway[] = HOTEL_BURROW.doorways;
export const HOTEL_WINDOWS: readonly BurrowWindow[] = HOTEL_BURROW.windows;

export const cellNamed = (name: string): Cell => HOTEL_CELLS.find((cell) => cell.name === name)!;
export const seenInHotel = sightIn(HOTEL_BURROW);
