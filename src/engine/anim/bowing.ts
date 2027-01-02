/** @central Bowing down to something low and coming up again, as one stance with one number, `share`: 0 stands upright, 1 is as low as the body goes with both feet where they are. It is written in the space of whoever stands: the floor beneath them is the origin, y up, z the way they face. The knees bend and the hips go back as the trunk leans over, so the weight stays over the feet. `bowTo` says how far one has to bow for a hand to come to a spot, and no further: to a high shelf one does not bow at all. */
import { LIMB, REST_POSE, sideSign, type Side } from '../body/anatomy.ts';
import { HAND_SHAPES } from '../body/hands.ts';
import { add, distanceBetween, mix, sub, type Vec3 } from '../math/vec3.ts';
import { shoulderOf, type Stance } from './reaching.ts';

export const BOWING = { leans: 74, hipShare: 0.44, headShare: 0.62, drops: 0.3, goesBack: 0.15, heelSpread: 0.115, arm: 0.5, steps: 24, kneeRest: [0.03, 0.05, 0.1] } as const;

const FLAT_FOOT: Vec3 = sub(REST_POSE.toeR, REST_POSE.ankleR);

const trunkAt = (share: number): Pick<Stance, 'hips' | 'facing' | 'lean' | 'turn' | 'hipShare' | 'headShare'> => ({
  hips: [0, REST_POSE.hipR[1] - 0.012 - BOWING.drops * share ** 1.3, REST_POSE.hipR[2] - BOWING.goesBack * share],
  facing: [0, 0, 1],
  lean: BOWING.leans * share,
  turn: 0,
  hipShare: BOWING.hipShare,
  headShare: BOWING.headShare,
});

export function bowingStance(share: number): Stance {
  const trunk = trunkAt(share);
  const foot = (side: Side): Stance['feet'][Side] => {
    const out = sideSign(side);
    return { ankle: [out * BOWING.heelSpread, LIMB.ankleHeight, REST_POSE.ankleR[2]], toes: [out * 0.05, FLAT_FOOT[1], FLAT_FOOT[2]], knee: [out * 0.2, 0.1, 1] };
  };
  const hand = (side: Side): Stance['hands'][Side] => {
    const out = sideSign(side);
    const shoulder = shoulderOf(trunk, side);
    const hangs = sub(REST_POSE[`wrist${side}`], REST_POSE[`shoulder${side}`]);
    const knee = add(mix(trunk.hips, [0, LIMB.ankleHeight + LIMB.shin, 0.12], 0.75), [out * 0.13, BOWING.kneeRest[1], BOWING.kneeRest[2]]);
    const at = mix(hangs, sub(knee, shoulder), share);
    const goal = { free: { fromShoulder: [at[0] * out, at[1], at[2]] as Vec3, shape: HAND_SHAPES.easy } };
    return { from: goal, to: goal, share: 1 };
  };
  return { ...trunk, feet: { L: foot('L'), R: foot('R') }, hands: { L: hand('L'), R: hand('R') } };
}

export interface BowTo {
  readonly share: number;
  readonly short: number;
}

export function bowTo(spot: Vec3, side: Side): BowTo {
  const shortAt = (share: number): number => distanceBetween(shoulderOf(trunkAt(share), side), spot) - BOWING.arm;
  let best = { share: 0, short: shortAt(0) };
  for (let step = 1; step <= BOWING.steps && best.short > 0; step++) {
    const share = step / BOWING.steps;
    const short = shortAt(share);
    if (short < best.short) best = { share, short: Math.max(0, short) };
  }
  return best;
}
