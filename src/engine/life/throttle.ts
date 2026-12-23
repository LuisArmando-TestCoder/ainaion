/** @central The throttle of the whole flock: it never rests. Every few seconds it wants another speed, and now and then it dashes, almost to hyperdrive, then drops back and drifts. A dash ends by itself, so how fast the ships will fly in the coming seconds is known ahead of time. */
import { atRest, type Eased, eased } from './eased.ts';
import type { Rng } from '../rng/rng.ts';

export const THROTTLE = {
  ease: 1.7,
  drifts: [0.6, 1.7],
  driftSeconds: [1.8, 4],
  dash: 3.4,
  dashSeconds: 2.3,
  dashChance: 0.28,
  afterDash: 0.6,
  corridorSeconds: 6,
  steadyWithin: 0.15,
} as const;

export interface Throttle {
  readonly speed: Eased;
  readonly until: number;
  readonly isDash: boolean;
}

export const openThrottle = (now: number): Throttle => ({ speed: atRest(1), until: now, isDash: false });

export function throttleAhead({ speed, until, isDash }: Throttle, now: number, later: number): Eased {
  const held = isDash ? Math.max(0, until - now) : later;
  if (later <= held) return eased(speed, THROTTLE.ease, later);
  return eased({ ...eased(speed, THROTTLE.ease, held), wanted: THROTTLE.afterDash }, THROTTLE.ease, later - held);
}

const between = ([least, most]: readonly [number, number], share: number): number => least + (most - least) * share;

export function dashing(throttle: Throttle, now: number): Throttle {
  return { speed: { ...throttle.speed, wanted: THROTTLE.dash }, until: now + THROTTLE.dashSeconds, isDash: true };
}

export function nextThrottle(throttle: Throttle, now: number, chance: Rng): Throttle {
  const wanted = throttle.isDash ? THROTTLE.afterDash : between(THROTTLE.drifts, chance());
  return { speed: { ...throttle.speed, wanted }, until: now + between(THROTTLE.driftSeconds, chance()), isDash: false };
}

export const steadied = (throttle: Throttle, now: number): Throttle => ({ speed: { ...throttle.speed, wanted: 1 }, until: now + THROTTLE.driftSeconds[0], isDash: false });
export const isSteadyThrottle = ({ speed }: Throttle): boolean => Math.abs(speed.value - 1) < THROTTLE.steadyWithin && Math.abs(speed.change) < THROTTLE.steadyWithin;
