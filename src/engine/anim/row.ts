/** @central The seated rower. The hands hold the oar handles wherever the oars are, and everything else follows from them: the trunk swings forward to the catch and leans back at the finish, turns a little when one hand is ahead of the other, the arms fold in at the end of the pull, and the legs brace against the footboard. The frame is the boat's own, and the rower faces the stern. */
import { LIMB, sideSign, type Side } from '../body/anatomy.ts';
import { rotateAround, type Vec3 } from '../math/vec3.ts';
import type { FootGoal, HeldBar, Stance } from './reaching.ts';

export const ROWER = {
  finishReach: 0,
  catchReach: 0.57,
  leanBack: -15,
  leanForward: 35,
  farthestLean: 66,
  lowGrips: { below: 0.6, leans: 150 },
  hipShare: 0.35,
  headShare: 0.35,
  turnPerMetre: 26,
  heelSpread: 0.13,
  footTilt: 52,
} as const;

export interface RowerReach {
  readonly hips: Vec3;
  readonly heels: Vec3;
  readonly grips: Readonly<Record<Side, HeldBar>>;
}

const DEGREE = Math.PI / 180;
const ASTERN: Vec3 = [0, 0, -1];

export function rowerLean({ grips, hips }: RowerReach): number {
  const reach = hips[2] - (grips.L.at[2] + grips.R.at[2]) / 2 - 0.12;
  const share = (reach - ROWER.finishReach) / (ROWER.catchReach - ROWER.finishReach);
  const stoop = Math.max(0, ROWER.lowGrips.below - (grips.L.at[1] + grips.R.at[1]) / 2) * ROWER.lowGrips.leans;
  return Math.max(ROWER.leanBack - 5, Math.min(ROWER.farthestLean, ROWER.leanBack + (ROWER.leanForward - ROWER.leanBack) * share + stoop));
}

export function bracedFoot(side: Side, heels: Vec3): FootGoal {
  const out = -sideSign(side);
  return {
    ankle: [heels[0] + out * ROWER.heelSpread, heels[1] + LIMB.ankleHeight * 0.7, heels[2]],
    toes: rotateAround([out * 0.12, 0, -1], [1, 0, 0], ROWER.footTilt * DEGREE),
    knee: [out * 0.25, 1, -0.3],
  };
}

export function rowerStance(reach: RowerReach): Stance {
  const { grips, hips, heels } = reach;
  const holding = (side: Side): Stance['hands'][Side] => ({ from: { holds: grips[side] }, to: { holds: grips[side] }, share: 1 });
  return {
    hips,
    facing: ASTERN,
    lean: rowerLean(reach),
    turn: (grips.R.at[2] - grips.L.at[2]) * ROWER.turnPerMetre,
    hipShare: ROWER.hipShare,
    headShare: ROWER.headShare,
    feet: { L: bracedFoot('L', heels), R: bracedFoot('R', heels) },
    hands: { L: holding('L'), R: holding('R') },
  };
}
