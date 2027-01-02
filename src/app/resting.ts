/** @central Between the controls and the seats, beds and tables: which short help to show, and how long. E is shared with the ship: whatever of the ship is at hand comes first. */
import type { AtHand } from '../engine/physics/index.ts';
import { THING_ROW_FLOATS } from '../engine/world/index.ts';
import type { Layout } from './in-between.ts';

export const RESTING_HELP = { shownFor: 7 } as const;
export const LAID_GLIDE = { stride: THING_ROW_FLOATS, farthestMove: 0.5 } as const satisfies Layout;

export type SeatHelp = 'none' | 'rise' | 'sip' | AtHand['does'];

export interface SeatHint {
  readonly step: (isSeated: boolean, atHand: Pick<AtHand, 'does'> | null, seconds: number, hasDrink?: boolean) => SeatHelp;
}

export function createSeatHint(): SeatHint {
  let seatedFor = 0;
  return {
    step: (isSeated, atHand, seconds, hasDrink = false) => {
      seatedFor = isSeated ? seatedFor + seconds : 0;
      if (isSeated) return seatedFor < RESTING_HELP.shownFor ? (hasDrink ? 'sip' : 'rise') : 'none';
      return atHand?.does ?? 'none';
    },
  };
}
