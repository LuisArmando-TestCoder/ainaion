import type { Lean } from '../anim/gait.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { cross, dot, type Vec3 } from '../math/vec3.ts';
import { upOf, type WalkerState } from './walker.ts';

export const LEAN_MOTION: Motion = { frequency: 1.3, damping: 0.5, response: 1.6 };
const ACCELERATION_LEAN = 0.06;
const TURN_LEAN = 0.22;
const MAX_LEAN = 0.35;

const clamp = (value: number): number => Math.max(-MAX_LEAN, Math.min(MAX_LEAN, value));

export function desiredLean(before: WalkerState, after: WalkerState, seconds: number): Lean {
  const acceleration = (after.speed - before.speed) / seconds;
  const turnRate = Math.asin(Math.max(-1, Math.min(1, dot(cross(before.forward, after.forward), upOf(after))))) / seconds;
  return { forward: clamp(ACCELERATION_LEAN * acceleration), side: clamp(-TURN_LEAN * turnRate * after.speed) };
}

export function createLeanFilter(): { readonly step: (target: Lean, seconds: number) => Lean } {
  let state: SecondOrder = settleAt([0, 0, 0]);
  return {
    step: (target, seconds) => {
      const input: Vec3 = [target.forward, target.side, 0];
      state = stepSecondOrder(state, LEAN_MOTION, input, seconds);
      return { forward: state.value[0], side: state.value[1] };
    },
  };
}
