import { GRAVITY } from '../gravity/pull.ts';
import type { Lean } from '../anim/gait.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { cross, dot, type Vec3 } from '../math/vec3.ts';
import { upOf, type WalkerState } from './walker.ts';

export const LEAN_MOTION: Motion = { frequency: 1.3, damping: 0.5, response: 1.6 };
export const BANK_MOTION: Motion = { frequency: 0.9, damping: 1, response: 0 };
export const BANK = { share: 0.15, most: 0.04 } as const;
export const SLOPE_MOTION: Motion = { frequency: 0.45, damping: 1, response: 0 };
const ACCELERATION_LEAN = 0.03;
const CROSS_SLOPE_LEAN = 0.3;
const MAX_LEAN = 0.35;
const MAX_PUSH_LEAN = 0.055;
const WIND_LEAN = 0.3;

const clamp = (value: number): number => Math.max(-MAX_LEAN, Math.min(MAX_LEAN, value));

export function bankFor(turnRate: number, speed: number, gravity = GRAVITY): number {
  const balanced = Math.atan((turnRate * speed) / gravity) * BANK.share;
  return Math.max(-BANK.most, Math.min(BANK.most, balanced));
}

export function desiredLean(before: WalkerState, after: WalkerState, seconds: number, headwind = 0, gravity = GRAVITY): Lean {
  const acceleration = (after.speed - before.speed) / seconds;
  const turnRate = Math.asin(Math.max(-1, Math.min(1, dot(cross(before.forward, after.forward), upOf(after))))) / seconds;
  return { forward: Math.max(-MAX_PUSH_LEAN, Math.min(MAX_PUSH_LEAN, ACCELERATION_LEAN * acceleration)) + WIND_LEAN * headwind, side: clamp(bankFor(turnRate, after.speed, gravity) - CROSS_SLOPE_LEAN * Math.atan(after.sideSlope)), feltSlope: after.slope };
}

export function createLeanFilter(): { readonly step: (target: Lean, seconds: number) => Lean } {
  let push: SecondOrder = settleAt([0, 0, 0]);
  let bank: SecondOrder = settleAt([0, 0, 0]);
  let felt: SecondOrder | null = null;
  return {
    step: (target, seconds) => {
      const slope: Vec3 = [target.feltSlope ?? 0, 0, 0];
      push = stepSecondOrder(push, LEAN_MOTION, [target.forward, 0, 0], seconds);
      bank = stepSecondOrder(bank, BANK_MOTION, [target.side, 0, 0], seconds);
      felt = stepSecondOrder(felt ?? settleAt(slope), SLOPE_MOTION, slope, seconds);
      return { forward: push.value[0], side: bank.value[0], feltSlope: felt.value[0] };
    },
  };
}
