import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REST_POSE, SIDES, type BodyPose } from '../src/engine/body/anatomy.ts';
import { FIGURE_REST } from '../src/engine/body/figure-rig.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { breastboneOf, SHOULDER_GIRDLE, withShoulderGirdle } from '../src/engine/body/shoulder-girdle.ts';
import { dot, length, sub } from '../src/engine/math/vec3.ts';

const MILLIMETRE = 0.001;

test('with the arms straight out as the skin was bound, the collarbones stay where they are', () => {
  const posed = withShoulderGirdle(FIGURE_REST);
  for (const side of SIDES) assert.ok(length(sub(posed[`shoulder${side}`], FIGURE_REST[`shoulder${side}`])) < MILLIMETRE, side);
});

test('letting the arms hang lowers both shoulders by the same amount', () => {
  const posed = withShoulderGirdle(REST_POSE);
  const up = frameOf(REST_POSE, 'chest').up;
  const drops = SIDES.map((side) => dot(sub(REST_POSE[`shoulder${side}`], posed[`shoulder${side}`]), up));
  assert.ok(drops[0]! > 0.01, `shoulder drops ${drops[0]}`);
  assert.ok(Math.abs(drops[0]! - drops[1]!) < MILLIMETRE);
});

test('the collarbone keeps its length and the arm keeps its shape', () => {
  const posed = withShoulderGirdle(REST_POSE);
  const spans = [['shoulder', 'elbow'], ['elbow', 'wrist'], ['wrist', 'hand']] as const;
  for (const side of SIDES) {
    const breastbone = breastboneOf(REST_POSE, side);
    const [before, after] = [REST_POSE, posed].map((pose) => length(sub(pose[`shoulder${side}`], breastbone)));
    assert.ok(Math.abs(before! - after!) < MILLIMETRE, `the ${side} collarbone`);
    for (const [from, to] of spans) {
      const a = `${from}${side}` as const;
      const b = `${to}${side}` as const;
      assert.ok(Math.abs(length(sub(posed[b], posed[a])) - length(sub(REST_POSE[b], REST_POSE[a]))) < MILLIMETRE, `${a} to ${b}`);
    }
  }
});

test('however far the arm swings, the collarbone never turns past its limit', () => {
  const up = frameOf(REST_POSE, 'chest').up;
  const raised: BodyPose = { ...REST_POSE, elbowL: sub(REST_POSE.shoulderL, [up[0] * -0.3, up[1] * -0.3, up[2] * -0.3]) };
  const posed = withShoulderGirdle(raised);
  const breastbone = breastboneOf(raised, 'L');
  const before = sub(raised.shoulderL, breastbone);
  const after = sub(posed.shoulderL, breastbone);
  const turned = Math.acos(Math.min(1, dot(before, after) / (length(before) * length(after))));
  assert.ok(turned <= SHOULDER_GIRDLE.mostRadians + 1e-6);
});
