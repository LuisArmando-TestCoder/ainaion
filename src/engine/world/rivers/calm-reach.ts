/** @central Where a river is calm enough for a boat to wait: no white water and no fall from a little above to some way below. Every river is asked the same, on a planet or in a cave. */
import type { RiverPoint } from './river-net.ts';

export const CALM_REACH = { white: 0.05, above: 2, below: 9, steps: 1 } as const;

export function isCalmAt(line: readonly RiverPoint[], index: number): boolean {
  const { white, above, below, steps } = CALM_REACH;
  if (index + 1 >= line.length) return false;
  return line.slice(Math.max(0, index - above), index + below).every((point, step, near) => point.white <= white && point.leaves === 0 && (step === 0 || near[step - 1]!.level - point.level < steps));
}
