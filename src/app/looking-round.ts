/** @central Whether the being looks where the picture looks. Through its own eyes it always does. Seen from outside it does once the visitor has turned the view by hand, and it goes on doing so while it stands; a new direction to walk in, or walking on without touching the view, turns its eyes back to the way ahead. */
import type { MoveCommand } from './steering.ts';

export const LOOKING_ROUND = { from: 0.35, walksOnFor: 2.5, stick: 0.2 } as const;

export interface Looks {
  readonly turned: number;
  readonly isLooking: boolean;
  readonly move: Pick<MoveCommand, 'ahead' | 'aside'>;
  readonly isFirstPerson: boolean;
}

export interface LookingRound {
  readonly step: (looks: Looks, seconds: number) => boolean;
}

export function createLookingRound(): LookingRound {
  let turnedBy = 0;
  let unattended = 0;
  let stick: number | null = null;
  return {
    step: ({ turned, isLooking, move, isFirstPerson }, seconds) => {
      const walks = move.ahead === 0 && move.aside === 0 ? null : Math.atan2(move.aside, move.ahead);
      const setsOff = walks !== null && (stick === null || Math.cos(walks - stick) < Math.cos(LOOKING_ROUND.stick));
      stick = setsOff || walks === null ? walks : stick;
      unattended = isLooking || walks === null ? 0 : unattended + seconds;
      turnedBy = setsOff || unattended > LOOKING_ROUND.walksOnFor ? 0 : turnedBy + Math.abs(turned);
      return isFirstPerson || turnedBy > LOOKING_ROUND.from;
    },
  };
}
