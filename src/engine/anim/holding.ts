/** @central Arms that leave whatever they were doing to hold something. The rest of the body keeps its own pose, so the being can walk, run or jump with a staff in its hand. An arm is moved by its joints, never by its points: from hanging free to holding, and from one hold to the next, each joint turns from its one angle to its other, so everything on the way is a pose an arm can take. `share` says how far the arm has come: at 0 it is untouched, at 1 it is where the hold puts it. */
import { SIDES, type BodyPose, type Side } from '../body/anatomy.ts';
import { ARM_TURNS, armTurns, mixedTurns, placedArm, reachedArm, withArm, type ArmTurns, type PlacedArm } from '../body/arm-joints.ts';
import { frameOf } from '../body/frames.ts';
import { gripAround, type BarToHold } from '../body/grip.ts';
import { blendedShape, HAND_SHAPES } from '../body/hands.ts';
import { palmDrawn } from '../body/skinning.ts';
import type { Reached } from './reaching.ts';

export const HOLDING = { quickest: 9, closes: [0.45, 1], keepsFrom: 0.3 } as const;

export interface ArmHold {
  readonly turns: ArmTurns;
  readonly share: number;
  readonly radius: number;
  readonly opens: number;
}

export type ArmHolds = Readonly<Record<Side, ArmHold | null>>;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

export const turnsOf = ({ pose, hands }: Reached, side: Side): ArmTurns => armTurns(pose, side, hands[side].held > 0.5 ? hands[side].palm : palmDrawn(pose, side));

export function armOf(pose: BodyPose, side: Side, turns: ArmTurns): PlacedArm {
  return placedArm(frameOf(pose, 'chest'), pose[`shoulder${side}`], side, turns);
}

export function turnsHolding(pose: BodyPose, side: Side, bar: BarToHold, easy: ArmTurns, from?: ArmTurns): ArmTurns {
  return reachedArm({ chest: frameOf(pose, 'chest'), shoulder: pose[`shoulder${side}`], side, bar, easy, ...(from && { from }) });
}

export function turnedToward(from: ArmTurns, to: ArmTurns, seconds: number): ArmTurns {
  const furthest = Math.max(...ARM_TURNS.map((turn) => Math.abs(to[turn] - from[turn])));
  return furthest <= HOLDING.quickest * seconds ? to : mixedTurns(from, to, (HOLDING.quickest * seconds) / furthest);
}

export function onTheWay(from: ArmTurns, over: ArmTurns, to: ArmTurns, share: number): ArmTurns {
  return mixedTurns(mixedTurns(from, over, share), mixedTurns(over, to, share), share);
}

export function withArmsHolding(body: Reached, holds: ArmHolds): Reached {
  return SIDES.reduce<Reached>((held, side) => {
    const hold = holds[side];
    if (!hold || hold.share <= 0) return held;
    const { turns, share, radius, opens } = hold;
    const arm = armOf(held.pose, side, share < 1 ? mixedTurns(turnsOf(body, side), turns, share) : turns);
    const [from, to] = HOLDING.closes;
    const closed = clamp01((share - from) / (to - from)) * (1 - opens);
    const reaching = blendedShape(body.hands[side].shape, HAND_SHAPES.open, clamp01(share / from));
    const hand = { shape: blendedShape(reaching, gripAround(radius).shape, closed), palm: arm.palm, held: Math.max(body.hands[side].held, clamp01(share / HOLDING.keepsFrom)) };
    return { pose: withArm(held.pose, side, arm), hands: { ...held.hands, [side]: hand } };
  }, body);
}
