/** @central Arms that leave whatever they were doing to hold something. The rest of the body keeps its own pose, so the being can walk, run or jump with a staff in its hand. An arm is moved by its joints, never by its points: from hanging free to holding, and from one hold to the next, each joint turns from its one angle to its other, so everything on the way is a pose an arm can take. `share` says how far the arm has come: at 0 it is untouched, at 1 it is where the hold puts it. `swungToward` is for an arm that follows something that moves: it can neither turn nor change its pace faster than its limits, so it slows down before it arrives and never jerks. */
import { SIDES, type BodyPose, type Side } from '../body/anatomy.ts';
import { ARM_TURNS, armTurns, mixedTurns, placedArm, reachedArm, withArm, withinRange, type ArmLengths, type ArmTurns, type PlacedArm } from '../body/arm-joints.ts';
import { frameOf } from '../body/frames.ts';
import type { BarToHold } from '../body/grip.ts';
import { blendedShape, HAND_SHAPES, type HandShape } from '../body/hands.ts';
import { palmDrawn } from '../body/skinning.ts';
import type { Reached } from './reaching.ts';

export const HOLDING = { quickest: 9, closes: [0.45, 1], keepsFrom: 0.3 } as const;

export interface ArmHold {
  readonly turns: ArmTurns;
  readonly share: number;
  readonly shape: HandShape;
  readonly opens: number;
  readonly pinches?: number;
  readonly from?: ArmTurns;
}

export type ArmHolds = Readonly<Record<Side, ArmHold | null>>;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

export const turnsOf = ({ pose, hands }: Reached, side: Side): ArmTurns => armTurns(pose, side, hands[side].held > 0.5 ? hands[side].palm : palmDrawn(pose, side));

export function armOf(pose: BodyPose, side: Side, turns: ArmTurns, limb?: ArmLengths): PlacedArm {
  return placedArm(frameOf(pose, 'chest'), pose[`shoulder${side}`], side, turns, limb);
}

export function turnsHolding(pose: BodyPose, side: Side, bar: BarToHold, easy: ArmTurns, from?: ArmTurns): ArmTurns {
  return reachedArm({ chest: frameOf(pose, 'chest'), shoulder: pose[`shoulder${side}`], side, bar, easy, ...(from && { from }) });
}

export function turnedToward(from: ArmTurns, to: ArmTurns, seconds: number, quickest: number = HOLDING.quickest): ArmTurns {
  const furthest = Math.max(...ARM_TURNS.map((turn) => Math.abs(to[turn] - from[turn])));
  return furthest <= quickest * seconds ? to : mixedTurns(from, to, (quickest * seconds) / furthest);
}

export interface SwingingArm {
  readonly turns: ArmTurns;
  readonly pace: ArmTurns;
}

export interface SwingLimits {
  readonly quickest: number;
  readonly quickening: number;
}

const perTurn = (of: (turn: (typeof ARM_TURNS)[number]) => number): ArmTurns => Object.fromEntries(ARM_TURNS.map((turn) => [turn, of(turn)])) as unknown as ArmTurns;
const mostTurn = (turns: ArmTurns): number => Math.max(...ARM_TURNS.map((turn) => Math.abs(turns[turn])));

export const armAtRest = (turns: ArmTurns): SwingingArm => ({ turns, pace: perTurn(() => 0) });

export const swungBy = (from: SwingingArm, turns: ArmTurns, seconds: number): SwingingArm => ({ pace: perTurn((turn) => (turns[turn] - from.turns[turn]) / seconds), turns });

export function swungToward(arm: SwingingArm, to: ArmTurns, seconds: number, { quickest, quickening }: SwingLimits): SwingingArm {
  const { turns, pace } = arm;
  const left = perTurn((turn) => to[turn] - turns[turn]);
  const far = mostTurn(left);
  const perStep = quickening * seconds;
  const stopsWithin = (perStep * (Math.sqrt(1 + (8 * far) / (perStep * seconds)) - 1)) / 2;
  const capped = far === 0 ? 0 : Math.min(1 / seconds, quickest / far, stopsWithin / far);
  const change = perTurn((turn) => left[turn] * capped - pace[turn]);
  const allowed = Math.min(1, perStep / Math.max(mostTurn(change), Number.MIN_VALUE));
  return swungBy(arm, withinRange(perTurn((turn) => turns[turn] + (pace[turn] + change[turn] * allowed) * seconds)), seconds);
}

export function onTheWay(from: ArmTurns, over: ArmTurns, to: ArmTurns, share: number): ArmTurns {
  return mixedTurns(mixedTurns(from, over, share), mixedTurns(over, to, share), share);
}

export function withArmsHolding(body: Reached, holds: ArmHolds, limb?: ArmLengths): Reached {
  return SIDES.reduce<Reached>((held, side) => {
    const hold = holds[side];
    if (!hold || hold.share <= 0) return held;
    const { turns, share, shape, opens, pinches = 0, from: free = turnsOf(body, side) } = hold;
    const arm = armOf(held.pose, side, share < 1 ? mixedTurns(free, turns, share) : turns, limb);
    const [from, to] = HOLDING.closes;
    const closed = clamp01((share - from) / (to - from)) * (1 - opens);
    const reaching = blendedShape(body.hands[side].shape, HAND_SHAPES.open, clamp01(share / from));
    const hand = { shape: blendedShape(reaching, shape, closed), palm: arm.palm, held: Math.max(body.hands[side].held, clamp01(share / HOLDING.keepsFrom)), pinches };
    return { pose: withArm(held.pose, side, arm), hands: { ...held.hands, [side]: hand } };
  }, body);
}
