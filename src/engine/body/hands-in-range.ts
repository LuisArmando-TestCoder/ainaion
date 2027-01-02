/** @central A hand that holds on rolls on its hold before the forearm would be twisted farther than a real one goes. It is the last word on every hand that holds, whatever placed it: every joint stays where it is, and the palm rolls about the line of the fingers just so far that the twist of the forearm comes back into ARM_RANGE. It rolls no faster than HANDS_IN_RANGE allows, so a hold that asks for the impossible from the other side never makes the hand leap. */
import { normalize, rotateAround, sub, type Vec3 } from '../math/vec3.ts';
import type { Restore } from '../math/restore.ts';
import { type BodyPose, SIDES, sideSign, type Side } from './anatomy.ts';
import { ARM_RANGE, armTurns } from './arm-joints.ts';
import type { HandPose, HandsPose } from './hands.ts';

export const HANDS_IN_RANGE = { fastest: 9, fullyFrom: 0.5, least: 1e-4, passes: 12 } as const;

interface Held {
  readonly pose: BodyPose;
  readonly hands: HandsPose;
}

export interface HandsInRange {
  readonly hold: <Body extends Held>(body: Body, seconds: number) => Body;
  readonly keep: () => Restore;
}

const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

const rolledPalm = (pose: BodyPose, side: Side, palm: Vec3, roll: number): Vec3 => rotateAround(palm, normalize(sub(pose[`hand${side}`], pose[`wrist${side}`])), sideSign(side) * roll);

function rollWanted(pose: BodyPose, side: Side, { palm, held }: HandPose): number {
  if (held <= 0) return 0;
  let roll = 0;
  for (let pass = 0; pass < HANDS_IN_RANGE.passes; pass += 1) {
    const { palmDown } = armTurns(pose, side, rolledPalm(pose, side, palm, roll));
    const short = clamp(palmDown, ...ARM_RANGE.palmDown) - palmDown;
    if (Math.abs(short) < HANDS_IN_RANGE.least) break;
    roll += short;
  }
  return Math.min(1, held / HANDS_IN_RANGE.fullyFrom) * roll;
}

const rolledOnItsHold = (pose: BodyPose, side: Side, hand: HandPose, roll: number): HandPose => (Math.abs(roll) < HANDS_IN_RANGE.least ? hand : { ...hand, palm: rolledPalm(pose, side, hand.palm, roll) });

export function createHandsInRange(): HandsInRange {
  let rolls: Readonly<Record<Side, number>> = { L: 0, R: 0 };
  return {
    hold: (body, seconds) => {
      const most = HANDS_IN_RANGE.fastest * seconds;
      const rolled = (side: Side): number => rolls[side] + clamp(rollWanted(body.pose, side, body.hands[side]) - rolls[side], -most, most);
      rolls = { L: rolled('L'), R: rolled('R') };
      const isRolled = SIDES.some((side) => Math.abs(rolls[side]) >= HANDS_IN_RANGE.least);
      return isRolled ? { ...body, hands: { L: rolledOnItsHold(body.pose, 'L', body.hands.L, rolls.L), R: rolledOnItsHold(body.pose, 'R', body.hands.R, rolls.R) } } : body;
    },
    keep: () => {
      const kept = rolls;
      return () => {
        rolls = kept;
      };
    },
  };
}
