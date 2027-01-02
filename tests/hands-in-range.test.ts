/** @central A hand that holds on never twists the forearm farther than a real one goes, and never rolls in a jump, whichever way its hold turns under it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type BodyPose, REST_POSE, SIDES, type Side } from '../src/engine/body/anatomy.ts';
import { ARM_RANGE, armTurns } from '../src/engine/body/arm-joints.ts';
import { createHandsInRange, HANDS_IN_RANGE } from '../src/engine/body/hands-in-range.ts';
import { HAND_SHAPES, type HandsPose } from '../src/engine/body/hands.ts';
import { normalize, rotateAround, sub, type Vec3 } from '../src/engine/math/vec3.ts';

const TICK = 1 / 60;
const TURNS_ROUND_IN = 600;
const SETTLED = 1e-3;
const pose: BodyPose = REST_POSE;
const fingersOf = (side: Side): Vec3 => normalize(sub(pose[`hand${side}`], pose[`wrist${side}`]));
const across = (side: Side): Vec3 => normalize(sub([0, 0, 1], fingersOf(side).map((each) => each * fingersOf(side)[2]) as unknown as Vec3));
const holding = (angle: number): HandsPose => ({
  L: { shape: HAND_SHAPES.easy, palm: rotateAround(across('L'), fingersOf('L'), angle), held: 1 },
  R: { shape: HAND_SHAPES.easy, palm: rotateAround(across('R'), fingersOf('R'), angle), held: 1 },
});
const twistOf = (side: Side, hands: HandsPose): number => armTurns(pose, side, hands[side].palm).palmDown;
const beyond = (twist: number): number => Math.max(0, ARM_RANGE.palmDown[0] - twist, twist - ARM_RANGE.palmDown[1]);

test('a palm asked to face any way at all comes to rest within the twist of a forearm', () => {
  for (let angle = -Math.PI; angle < Math.PI; angle += 0.1) {
    const inRange = createHandsInRange();
    const settled = Array.from({ length: 60 }, () => inRange.hold({ pose, hands: holding(angle) }, TICK)).at(-1)!;
    SIDES.forEach((side) => assert.ok(beyond(twistOf(side, settled.hands)) < SETTLED));
  }
});

test('a hold that turns right round under the hand never makes it leap', () => {
  const inRange = createHandsInRange();
  const turnsBy = (2 * Math.PI) / TURNS_ROUND_IN;
  let before = inRange.hold({ pose, hands: holding(0) }, TICK).hands;
  for (let tick = 1; tick < 2 * TURNS_ROUND_IN; tick += 1) {
    const { hands } = inRange.hold({ pose, hands: holding(tick * turnsBy) }, TICK);
    SIDES.forEach((side) => {
      const rolled = Math.acos(Math.min(1, hands[side].palm.reduce((sum, each, axis) => sum + each * before[side].palm[axis]!, 0)));
      assert.ok(rolled <= HANDS_IN_RANGE.fastest * TICK + turnsBy + SETTLED, `${side} rolled ${rolled.toFixed(3)} in one step`);
    });
    before = hands;
  }
});
