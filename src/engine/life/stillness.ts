/** @central How still somebody has become, from 0 to 1, for everything alive to read. It grows slowly while they stay where they are and goes quickly when they stir, and it asks nothing: nothing is lost by getting up. An animal reads it as `calm` of the `Stranger` it meets (mind.ts), so the stiller one sits the nearer it lets itself be met, and the more often it chooses a way that leads closer. STILLNESS holds how long it takes to come and to go, and how much of their caution the living give up for it. */
import type { Restore } from '../math/restore.ts';

export const STILLNESS = { comesIn: 75, goesIn: 5, caution: 0.88, drawnFrom: 0.25, drawn: 0.8, keepsOff: 0.45 } as const;

export interface Stillness {
  readonly now: () => number;
  readonly step: (isStill: boolean, seconds: number) => number;
  readonly keep: () => Restore;
}

export const cautionOf = (calm: number): number => 1 - STILLNESS.caution * calm;
export const drawOf = (calm: number): number => (calm < STILLNESS.drawnFrom ? 0 : STILLNESS.drawn * calm);

export function createStillness(): Stillness {
  let still = 0;
  return {
    now: () => still,
    step: (isStill, seconds) => {
      still = Math.max(0, Math.min(1, still + (isStill ? seconds / STILLNESS.comesIn : -seconds / STILLNESS.goesIn)));
      return still;
    },
    keep: () => {
      const kept = still;
      return () => {
        still = kept;
      };
    },
  };
}
