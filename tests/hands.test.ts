import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HANDS_IN_MOTION, handsInMotion } from '../src/engine/anim/hands.ts';
import { LIMB, REST_POSE, SIDES } from '../src/engine/body/anatomy.ts';
import { parseFigureMesh, FIGURE_VERTEX_BYTES } from '../src/engine/body/figure-mesh.ts';
import { FIGURE_REST } from '../src/engine/body/figure-rig.ts';
import { gripAround } from '../src/engine/body/grip.ts';
import { DRAWN_BONES, FINGER_FLESH, FINGERS, fingerBone, HAND_REST, PHALANGES } from '../src/engine/body/hand-rig.ts';
import { blendedShape, foldedFinger, HAND_SHAPES, movedBy, OPEN_HANDS } from '../src/engine/body/hands.ts';
import { boneTransforms } from '../src/engine/body/skinning.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';

const mesh = parseFigureMesh(new Uint8Array(readFileSync('assets/figure.bin')));

test('every joint of every finger moves skin of its own', () => {
  const leads = new Map<number, number>();
  for (let v = 0; v < mesh.vertexCount; v++) {
    const bone = mesh.attributes[v * FIGURE_VERTEX_BYTES + 4]!;
    leads.set(bone, (leads.get(bone) ?? 0) + 1);
  }
  for (const side of SIDES) for (const finger of FINGERS) for (const phalanx of PHALANGES) {
    const name = fingerBone(finger, phalanx, side);
    assert.ok((leads.get(DRAWN_BONES.indexOf(name)) ?? 0) >= 4, `${name} leads ${leads.get(DRAWN_BONES.indexOf(name)) ?? 0} vertices`);
  }
});

test('a finger folds joint by joint and never comes apart', () => {
  for (const shape of Object.values(HAND_SHAPES)) for (const finger of FINGERS) {
    const bones = foldedFinger(finger, shape);
    for (const phalanx of [1, 2] as const) {
      const joint = HAND_REST[finger][phalanx]!;
      assert.ok(distanceBetween(movedBy(bones[phalanx - 1]!, joint), movedBy(bones[phalanx]!, joint)) < 1e-9, `${finger} parts at joint ${phalanx}`);
    }
  }
  const halfway = blendedShape(HAND_SHAPES.open, HAND_SHAPES.easy, 0.5);
  assert.ok(Math.abs(halfway.index[0] - (HAND_SHAPES.open.index[0] + HAND_SHAPES.easy.index[0]) / 2) < 1e-9);
});

for (const radius of [0.018, 0.026, 0.048]) test(`a hand closes round a bar of ${radius * 1000} mm: every finger touches it and none sinks in`, () => {
  const { shape, bar, along } = gripAround(radius);
  const outside = (point: Vec3): number => length(cross(sub(point, bar), along)) - radius;
  for (const finger of FINGERS) {
    const bones = foldedFinger(finger, shape);
    const gaps = PHALANGES.flatMap((phalanx) => [0.2, 0.4, 0.6, 0.8, 1].map((share) => {
      const [from, to] = [HAND_REST[finger][phalanx]!, HAND_REST[finger][phalanx + 1]!];
      return outside(movedBy(bones[phalanx]!, add(from, scale(sub(to, from), share)))) - FINGER_FLESH[finger][phalanx]!;
    }));
    const nearest = Math.min(...gaps);
    assert.ok(nearest > -0.004, `the ${finger} sinks ${(-nearest * 1000).toFixed(1)} mm into the bar`);
    assert.ok(nearest < 0.006, `the ${finger} floats ${(nearest * 1000).toFixed(1)} mm off the bar`);
  }
});

test('a held hand is drawn exactly where its joints are, though the shoulders shift the arm', () => {
  const reaching = { ...REST_POSE };
  for (const side of SIDES) {
    const out = side === 'R' ? 1 : -1;
    const away = Math.sign(REST_POSE[`shoulder${side}`][0]) || out;
    reaching[`elbow${side}`] = add(REST_POSE[`shoulder${side}`], scale(normalize([away * 0.08, -0.12, 0.24]), LIMB.upperArm));
    reaching[`wrist${side}`] = add(reaching[`elbow${side}`], scale(normalize([0, 0.06, 0.25]), LIMB.forearm));
    reaching[`hand${side}`] = add(reaching[`wrist${side}`], [0, 0, 0.08]);
  }
  const held = { L: { ...OPEN_HANDS.L, held: 1 }, R: { ...OPEN_HANDS.R, held: 1 } };
  const bones = boneTransforms(reaching, 0, 0, held);
  for (const side of SIDES) {
    const drawn = movedBy(bones[DRAWN_BONES.indexOf(`hand${side}`)]!, FIGURE_REST[`wrist${side}`]);
    assert.ok(distanceBetween(drawn, reaching[`wrist${side}`]) < 1e-3, `the ${side} wrist is drawn ${distanceBetween(drawn, reaching[`wrist${side}`])} m off`);
  }
});

test('the hands close a little to run and stay open and flat to swim', () => {
  const curl = (speed: number, swim: number): number => handsInMotion(speed, swim).R.shape.middle.reduce((sum, fold) => sum + fold, 0);
  assert.ok(curl(HANDS_IN_MOTION.foldedAt, 0) > curl(0, 0) + 0.3);
  assert.ok(curl(HANDS_IN_MOTION.foldedAt, 1) < curl(HANDS_IN_MOTION.foldedAt, 0));
  assert.ok(dot(handsInMotion(1, 0).R.palm, handsInMotion(1, 0).R.palm) > 0.9);
});
