/** @central The last stretch of life, kept so that it can be played backwards. Every few steps it keeps a way back to that moment; going back hands them out, the newest first. Where the past cannot be put back, such as after a portal, the tape is cleared and time can only stand still there. */
import type { Restore } from '../engine/math/index.ts';

export const LIFE_TAPE = { everySteps: 3, mostMoments: 1200 } as const;

export interface Moment {
  readonly seconds: number;
  readonly restore: Restore;
}

export interface LifeTape {
  readonly record: (keep: () => Moment) => void;
  readonly back: () => Moment | undefined;
  readonly clear: () => void;
  readonly isEmpty: () => boolean;
}

export function createLifeTape(): LifeTape {
  const moments: Moment[] = [];
  let steps = 0;
  return {
    record: (keep) => {
      if (steps++ % LIFE_TAPE.everySteps !== 0) return;
      moments.push(keep());
      if (moments.length > LIFE_TAPE.mostMoments) moments.shift();
    },
    back: () => {
      steps = 0;
      return moments.pop();
    },
    clear: () => {
      moments.length = 0;
      steps = 0;
    },
    isEmpty: () => moments.length === 0,
  };
}
