/** @central No finger bends farther than a real one, whatever shape a hand is asked for. A shape far out of range is drawn as the nearest one a hand can make, for both bodies, and every shape the hands are given by name lies within the range. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODIES } from '../src/engine/body/bodies.ts';
import { FINGERS, PHALANGES } from '../src/engine/body/hand-rig.ts';
import { createFingerFolding, FINGER_RANGE, HAND_SHAPES, type HandShape } from '../src/engine/body/hands.ts';

const shapeWith = (angleOf: (range: readonly [number, number]) => number): HandShape => ({
  ...(Object.fromEntries(FINGERS.map((finger) => [finger, FINGER_RANGE[finger === 'thumb' ? 'thumb' : 'finger'].map(angleOf)])) as unknown as HandShape),
  across: angleOf(FINGER_RANGE.across),
});

test('a shape out of range is drawn as the nearest one a hand can make', () => {
  for (const { hands } of Object.values(BODIES)) {
    const folded = createFingerFolding(hands);
    for (const finger of FINGERS) {
      assert.deepEqual(folded(finger, shapeWith(([least]) => least - 1)), folded(finger, shapeWith(([least]) => least)));
      assert.deepEqual(folded(finger, shapeWith(([, most]) => most + 1)), folded(finger, shapeWith(([, most]) => most)));
    }
  }
});

test('every shape with a name lies within the range', () => {
  for (const [name, shape] of Object.entries<HandShape>(HAND_SHAPES)) {
    for (const finger of FINGERS) for (const phalanx of PHALANGES) {
      const [least, most] = FINGER_RANGE[finger === 'thumb' ? 'thumb' : 'finger'][phalanx]!;
      assert.ok(shape[finger][phalanx]! >= least && shape[finger][phalanx]! <= most, `${name}: ${finger} ${phalanx}`);
    }
  }
});
