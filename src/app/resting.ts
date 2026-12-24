/** @central Between the controls and the seats: which short help to show, and how long. E is shared with the ship: whatever of the ship is at hand comes first. */
export const RESTING_HELP = { shownFor: 7 } as const;

export type SeatHelp = 'none' | 'sit' | 'rise';

export interface SeatHint {
  readonly step: (isSeated: boolean, isInReach: boolean, seconds: number) => SeatHelp;
}

export function createSeatHint(): SeatHint {
  let seatedFor = 0;
  return {
    step: (isSeated, isInReach, seconds) => {
      seatedFor = isSeated ? seatedFor + seconds : 0;
      if (isSeated) return seatedFor < RESTING_HELP.shownFor ? 'rise' : 'none';
      return isInReach ? 'sit' : 'none';
    },
  };
}
