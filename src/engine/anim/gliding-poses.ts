/** @central How the being hangs under the staff glider, in the glider's own frame with y up and z to the nose. Prone, it lies along the wing as in a hang glider: hands on the bar, chest out ahead, hips behind them, insteps over the rest. Upright, it hangs under the wing with its feet ahead of it, ready to run out the landing. `prone` slides between the two, so legs swing down for a landing and trail out behind once the wing carries. */
import type { Side } from '../body/anatomy.ts';
import { sideSign } from '../body/anatomy.ts';
import { mix, normalize, type Vec3 } from '../math/vec3.ts';
import type { FootGoal, HeldBar, Stance } from './reaching.ts';

export const GLIDING_POSE = {
  prone: { hips: [0, -0.5, -0.15], lean: 84, hipShare: 0.95, headShare: 0.45, ankle: [0.09, -0.4, -0.86], toes: [0.02, -0.55, -1], knee: [0.1, -1, 0.1], elbows: [1, -0.6, -0.5] },
  upright: { hips: [0, -1.03, 0.3], lean: 8, hipShare: 0.4, headShare: 0.6, ankle: [0.1, -1.75, 0.42], toes: [0.1, -0.35, 1], knee: [0.1, 0.1, 1], elbows: [0.75, -1, -0.45] },
  strides: 0.12,
  sways: 0.07,
  feetBelow: 1.88,
} as const;

const between = (from: number, to: number, share: number): number => from + (to - from) * share;

export interface Hang {
  readonly prone: number;
  readonly sway: number;
  readonly shift: Vec3;
  readonly grips: Readonly<Record<Side, HeldBar>>;
}

export function glidingStance({ prone, sway, shift, grips }: Hang): Stance {
  const { upright, prone: lying, strides, sways } = GLIDING_POSE;
  const place = (from: Vec3, to: Vec3): Vec3 => mix(from, to, prone);
  const moved = (at: Vec3): Vec3 => [at[0] + shift[0] + sway * sways, at[1] + shift[1], at[2] + shift[2]];
  const foot = (side: Side): FootGoal => {
    const sign = sideSign(side);
    const sided = ([x, y, z]: Vec3): Vec3 => [x * sign, y, z];
    const stride = sign * strides * (1 - prone);
    const [x, y, z] = place(upright.ankle, lying.ankle);
    return { ankle: moved(sided([x, y + Math.max(0, stride) * 0.4, z + stride])), toes: normalize(sided(place(upright.toes, lying.toes))), knee: normalize(sided(place(upright.knee, lying.knee))) };
  };
  return {
    hips: moved(place(upright.hips, lying.hips)),
    facing: [0, 0, 1],
    lean: between(upright.lean, lying.lean, prone),
    turn: sway * -6,
    hipShare: between(upright.hipShare, lying.hipShare, prone),
    headShare: between(upright.headShare, lying.headShare, prone),
    elbows: place(upright.elbows, lying.elbows),
    feet: { L: foot('L'), R: foot('R') },
    hands: { L: { from: { holds: grips.L }, to: { holds: grips.L }, share: 1 }, R: { from: { holds: grips.R }, to: { holds: grips.R }, share: 1 } },
  };
}
