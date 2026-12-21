import type { Lean } from '../anim/gait.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { cross, dot, type Vec3 } from '../math/vec3.ts';
import { upOf, type WalkerState } from './walker.ts';

export const LEAN_MOTION: Motion = { frequency: 1.3, damping: 0.5, response: 1.6 };
export const SLOPE_MOTION: Motion = { frequency: 0.45, damping: 1, response: 0 };
const ACCELERATION_LEAN = 0.06;
const TURN_LEAN = 0.22;
const CROSS_SLOPE_LEAN = 0.3;
const MAX_LEAN = 0.35;
const MAX_PUSH_LEAN = 0.11;

const clamp = (value: number): number => Math.max(-MAX_LEAN, Math.min(MAX_LEAN, value));

export function desiredLean(before: WalkerState, after: WalkerState, seconds: number): Lean {
  const acceleration = (after.speed - before.speed) / seconds;
  const turnRate = Math.asin(Math.max(-1, Math.min(1, dot(cross(before.forward, after.forward), upOf(after))))) / seconds;
  return { forward: Math.max(-MAX_PUSH_LEAN, Math.min(MAX_PUSH_LEAN, ACCELERATION_LEAN * acceleration)), side: clamp(-TURN_LEAN * turnRate * after.speed - CROSS_SLOPE_LEAN * Math.atan(after.sideSlope)), feltSlope: after.slope };
}

export function createLeanFilter(): { readonly step: (target: Lean, seconds: number) => Lean } {
  let state: SecondOrder = settleAt([0, 0, 0]);
  let felt: SecondOrder | null = null;
  return {
    step: (target, seconds) => {
      const slope: Vec3 = [target.feltSlope ?? 0, 0, 0];
      state = stepSecondOrder(state, LEAN_MOTION, [target.forward, target.side, 0], seconds);
      felt = stepSecondOrder(felt ?? settleAt(slope), SLOPE_MOTION, slope, seconds);
      return { forward: state.value[0], side: state.value[1], feltSlope: felt.value[0] };
    },
  };
}
