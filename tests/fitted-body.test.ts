import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { targetPose } from '../src/engine/anim/gait.ts';
import { BONES, REST_POSE, SIDES, type BodyPose } from '../src/engine/body/anatomy.ts';
import { BODIES, BODY_NAMES, FIRST_BODY } from '../src/engine/body/bodies.ts';
import { createFitting, type Touching } from '../src/engine/body/fitted-body.ts';
import { FIGURE_VERTEX_BYTES, parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { DRAWN_BONES } from '../src/engine/body/hand-rig.ts';
import { createSkinning, skinVertex } from '../src/engine/body/skinning.ts';
import { add, distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';

const ON_FEET: Touching = { hands: { L: 0, R: 0 }, feet: 1 };
const PATHS = { female: 'assets/figure-female.bin', male: 'assets/figure.bin' } as const;
const MESHES = { female: parseFigureMesh(new Uint8Array(readFileSync(PATHS.female))), male: parseFigureMesh(new Uint8Array(readFileSync(PATHS.male))) };
const { female, male } = BODIES;
const fit = createFitting(female);
const SPEEDS = [0, 1.3, 3, 6, 9];
const PHASES = Array.from({ length: 40 }, (_, step) => step / 40);

function lowestSkin(name: 'female' | 'male', pose: BodyPose): number {
  const mesh = MESHES[name];
  const packed = createSkinning(BODIES[name]).boneDualQuaternions(pose);
  return Math.min(...Array.from({ length: mesh.vertexCount }, (_, v) => {
    const at = v * FIGURE_VERTEX_BYTES;
    const weights = Array.from(mesh.attributes.subarray(at + 8, at + 12), (weight) => weight / 255);
    return skinVertex(packed, { bones: mesh.attributes.subarray(at + 4, at + 8), weights }, [mesh.positions[v * 3]!, mesh.positions[v * 3 + 1]!, mesh.positions[v * 3 + 2]!])[1];
  }));
}

test('the being begins in the female body, about ten centimetres shorter than the male one', () => {
  assert.equal(FIRST_BODY, 'female');
  assert.ok(Math.abs(male.stature - female.stature - 0.1) < 1e-9);
});

for (const name of BODY_NAMES) {
  test(`the ${name} mesh stands as tall as it says, on the ground, and every point hangs whole on real bones`, () => {
    const mesh = MESHES[name];
    const heights = Array.from({ length: mesh.vertexCount }, (_, v) => mesh.positions[v * 3 + 1]!);
    assert.ok(Math.abs(Math.max(...heights) - BODIES[name].stature) < 0.01 && Math.abs(Math.min(...heights)) < 0.02);
    for (let v = 0; v < mesh.vertexCount; v++) {
      const at = v * FIGURE_VERTEX_BYTES;
      assert.ok(mesh.attributes.subarray(at + 4, at + 8).every((bone) => bone < DRAWN_BONES.length));
      assert.equal(mesh.attributes.subarray(at + 8, at + 12).reduce((sum, weight) => sum + weight, 0), 255);
    }
  });
}

test('the skeleton itself is worn unchanged', () => {
  assert.equal(createFitting(male)(REST_POSE, ON_FEET), REST_POSE);
});

test('a fitted body keeps the lengths of its own limbs at every pace', () => {
  for (const speed of SPEEDS) for (const phase of PHASES) {
    const pose = fit(targetPose(phase, speed), ON_FEET);
    for (const [from, to] of BONES.filter(([a, b]) => /hip|knee|ankle|shoulder|elbow|wrist/.test(a) && a.at(-1) === b.at(-1))) {
      assert.ok(Math.abs(distanceBetween(pose[from], pose[to]) - distanceBetween(female.rest[from], female.rest[to])) < 1e-3, `${from}-${to} at ${speed} m/s`);
    }
  }
});

test('her soles come down where his do', () => {
  for (const speed of [0, 1.3]) for (const phase of [0, 0.2, 0.4, 0.6, 0.8]) {
    const pose = targetPose(phase, speed);
    const apart = lowestSkin('female', fit(pose, ON_FEET)) - lowestSkin('male', pose);
    assert.ok(Math.abs(apart) < 0.02, `${(apart * 100).toFixed(1)} cm at phase ${phase} and ${speed} m/s`);
  }
});

test('no joint jumps from one moment of a stride to the next', () => {
  for (const speed of SPEEDS.slice(1)) {
    const strides = Array.from({ length: 241 }, (_, step) => targetPose((step / 240) % 1, speed));
    const farthest = (poses: readonly BodyPose[]): number => Math.max(...poses.slice(1).flatMap((pose, step) => Object.keys(pose).map((joint) => distanceBetween(pose[joint as keyof BodyPose], poses[step]![joint as keyof BodyPose]))));
    assert.ok(farthest(strides.map((pose) => fit(pose, ON_FEET))) < farthest(strides) * 1.35, `${speed} m/s`);
  }
});

test('hands that carry the body reach what they hold', () => {
  const rises = (point: Vec3): Vec3 => add(point, [0, 1.25, 0]);
  const hanging = { ...REST_POSE, ...Object.fromEntries(SIDES.flatMap((side) => {
    const shoulder = REST_POSE[`shoulder${side}`];
    return [[`elbow${side}`, add(shoulder, [0, 0.262, 0])], [`wrist${side}`, add(shoulder, [0, 0.458, 0])], [`hand${side}`, add(shoulder, [0, 0.69, 0])]];
  })) } as BodyPose;
  const lifted = Object.fromEntries(Object.entries(hanging).map(([joint, at]) => [joint, rises(at)])) as unknown as BodyPose;
  const pose = fit(lifted, { hands: { L: 1, R: 1 }, feet: 0 });
  for (const side of SIDES) assert.ok(distanceBetween(pose[`wrist${side}`], lifted[`wrist${side}`]) < 0.025);
});
