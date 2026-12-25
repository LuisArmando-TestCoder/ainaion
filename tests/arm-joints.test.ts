import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REST_POSE, SIDES, type Side } from '../src/engine/body/anatomy.ts';
import { ARM_RANGE, ARM_TURNS, armExcess, armTurns, barInHand, mixedTurns, placedArm, reachedArm, withArm, withinRange, type ArmTurns } from '../src/engine/body/arm-joints.ts';
import { FIGURE_BONES } from '../src/engine/body/figure-rig.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { EASY_HANDS, HAND_SHAPES, palmOf } from '../src/engine/body/hands.ts';
import { boneTransforms } from '../src/engine/body/skinning.ts';
import { distanceBetween, dot, type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/index.ts';

const chest = frameOf(REST_POSE, 'chest');
const shoulderOf = (side: Side): Vec3 => REST_POSE[`shoulder${side}`];
const EASY: ArmTurns = { ahead: 0.8, out: 0.4, inward: 0, bend: 1.2, palmDown: 0, toPalm: 0, toThumb: 0 };

function anyArms(count: number): readonly ArmTurns[] {
  const chance = createRng(11);
  return Array.from({ length: count }, () => withinRange(Object.fromEntries(ARM_TURNS.map((turn) => {
    const [least, most] = ARM_RANGE[turn];
    return [turn, least + (most - least) * chance()];
  })) as unknown as ArmTurns));
}

test('the turns of an arm can be read back from where its joints are and which way its palm faces', () => {
  for (const turns of anyArms(300).filter(({ bend }) => bend > 0.6)) for (const side of SIDES) {
    const arm = placedArm(chest, shoulderOf(side), side, turns);
    const read = armTurns(withArm(REST_POSE, side, arm), side, arm.palm);
    ARM_TURNS.forEach((turn) => assert.ok(Math.abs(read[turn] - turns[turn]) < 1e-6, `${turn} was ${turns[turn]} and reads ${read[turn]}`));
  }
});

test('a hand wrung round is noticed, though no joint has moved', () => {
  for (const side of SIDES) {
    const arm = placedArm(chest, shoulderOf(side), side, EASY);
    const pose = withArm(REST_POSE, side, arm);
    assert.equal(armExcess(armTurns(pose, side, arm.palm)).degrees, 0);
    const wrung: Vec3 = [-arm.palm[0], -arm.palm[1], -arm.palm[2]];
    assert.ok(armExcess(armTurns(pose, side, wrung)).degrees > 60);
  }
});

test('any mixture of two arms within their range is within it', () => {
  const arms = anyArms(120);
  arms.slice(1).forEach((to, index) => [0.2, 0.5, 0.8].forEach((share) => assert.ok(armExcess(mixedTurns(arms[index]!, to, share)).degrees < 1e-6)));
});

test('reaching for a bar never leaves the range of the arm, however the bar lies, and holds the bar when it can', () => {
  let held = 0;
  const arms = anyArms(200);
  for (const turns of arms) for (const side of SIDES) {
    const { at, thumbward } = barInHand(placedArm(chest, shoulderOf(side), side, turns), side, 0.02);
    const near = mixedTurns(EASY, turns, 0.6);
    const reached = reachedArm({ chest, shoulder: shoulderOf(side), side, bar: { at, thumbward, radius: 0.02 }, easy: near });
    assert.ok(armExcess(reached).degrees < 1e-6);
    const grip = barInHand(placedArm(chest, shoulderOf(side), side, reached), side, 0.02);
    if (distanceBetween(grip.at, at) < 0.01 && dot(grip.thumbward, thumbward) > 0.99) held++;
    const away: Vec3 = [at[0] * 3, at[1] * 3, at[2] * 3];
    assert.ok(armExcess(reachedArm({ chest, shoulder: shoulderOf(side), side, bar: { at: away, thumbward, radius: 0.02 }, easy: EASY })).degrees < 1e-6);
  }
  assert.ok(held > arms.length * 2 * 0.9, `held ${held} of ${arms.length * 2}`);
});

test('a held hand is drawn with its palm where the arm turns it, across the whole range', () => {
  for (const turns of anyArms(120).filter(({ bend }) => bend > 0.5)) for (const side of SIDES) {
    const arm = placedArm(chest, shoulderOf(side), side, turns);
    const drawn = boneTransforms(withArm(REST_POSE, side, arm), 0, 0, { ...EASY_HANDS, [side]: { shape: HAND_SHAPES.open, palm: arm.palm, held: 1 } });
    const palm = palmOf(drawn[FIGURE_BONES.indexOf(`hand${side}`)]!.rotation);
    assert.ok(dot(palm, arm.palm) > 0.99, `the palm is drawn ${((Math.acos(Math.min(1, dot(palm, arm.palm))) * 180) / Math.PI).toFixed(0)} degrees off`);
  }
});
