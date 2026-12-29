/** @central How anyone with a body walks toward something: which way and how fast to ask the legs to go, whoever asks, the person at the keys, the being when it is led, or somebody else's mind. */
import type { Vec3 } from '../math/vec3.ts';
import { headingToward, type WalkerIntent, type WalkerState } from './walker.ts';

export const HEADING_FOR = { turnGain: 4, quickestTurn: 2.2 } as const;

export function intentToward(wanted: Vec3, pace: number, walker: WalkerState): Pick<WalkerIntent, 'forward' | 'turn'> {
  const error = headingToward(walker, wanted);
  const turn = Math.max(-HEADING_FOR.quickestTurn, Math.min(HEADING_FOR.quickestTurn, error * HEADING_FOR.turnGain));
  return { forward: pace * Math.max(0, Math.cos(error)), turn };
}
