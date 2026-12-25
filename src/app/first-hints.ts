/** @central What a new player is told when the first door has closed and the keys are theirs: how to walk and how to look around. Each line stays until the player has done it, so nobody who watched without touching anything misses it, and what is left goes a while after the first of them is done. */
import type { Controls } from './input.ts';

export const FIRST_HINTS = { lingersFor: 14, looksBy: 0.15 } as const;

export type Hint = 'walk' | 'look';

export interface FirstHints {
  readonly step: (controls: Pick<Controls, 'move' | 'orbit' | 'pitch'>, seconds: number) => readonly Hint[];
}

export function createFirstHints(): FirstHints {
  const left = new Set<Hint>(['walk', 'look']);
  let first: { readonly orbit: number; readonly pitch: number } | undefined;
  let sinceFirst = 0;
  return {
    step: ({ move, orbit, pitch }, seconds) => {
      if (move.ahead !== 0 || move.aside !== 0) left.delete('walk');
      first ??= { orbit, pitch };
      if (Math.hypot(orbit - first.orbit, pitch - first.pitch) > FIRST_HINTS.looksBy) left.delete('look');
      if (left.size === 1) sinceFirst += seconds;
      if (sinceFirst > FIRST_HINTS.lingersFor) left.clear();
      return [...left];
    },
  };
}
