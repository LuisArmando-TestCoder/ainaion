import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REST_POSE, type BodyPose, type Joint } from '../src/engine/body/anatomy.ts';
import { acrossOf, CAPE, CAPE_INDEX_COUNT, CAPE_POINTS, CAPE_VERTEX_FLOATS, capeIndices, capePoint, packCape } from '../src/engine/body/cape-cloth.ts';
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { backPlaneOf, BODY_CAPSULES, collarPoint, createCape, pushedOut, type Cape } from '../src/engine/physics/cape.ts';
import { FLAT, SPHERE_RADIUS } from './support/terrains.ts';
import { readFileSync } from 'node:fs';
import { FIGURE_VERTEX_BYTES, parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { FIGURE_REST } from '../src/engine/body/figure-rig.ts';
import { boneDualQuaternions, skinVertex } from '../src/engine/body/skinning.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { PACES } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const FEET: Vec3 = [0, SPHERE_RADIUS, 0];
const CALM: Vec3 = [0, 0, 0];

function standingAt(offset: Vec3): BodyPose {
  return Object.fromEntries(Object.entries(REST_POSE).map(([joint, point]) => [joint, add(add(point, FEET), offset)])) as BodyPose;
}

const pose = standingAt([0, 0, 0]);
const pointOf = (cape: Cape, column: number, row: number): Vec3 => {
  const at = capePoint(column, row) * 3;
  const field = cape.positions();
  return [field[at]!, field[at + 1]!, field[at + 2]!];
};

function worn(wind: Vec3, seconds: number, body: (elapsed: number) => BodyPose = () => pose): Cape {
  const cape = createCape(body(0));
  for (let elapsed = 0; elapsed < seconds; elapsed += STEP) cape.step(body(elapsed), { wind, floor: SPHERE_RADIUS }, STEP);
  return cape;
}

function distanceToBody(point: Vec3): number {
  return Math.min(
    ...BODY_CAPSULES.map((capsule) => {
      const from = pose[capsule.from as Joint];
      const along = sub(pose[capsule.to as Joint], from);
      const span = dot(along, along);
      const share = span < 1e-9 ? 0 : Math.min(1, Math.max(0, dot(sub(point, from), along) / span));
      return length(sub(point, add(from, scale(along, share)))) - capsule.radius;
    }),
  );
}

const hemMiddle = (cape: Cape): Vec3 => pointOf(cape, (CAPE.columns - 1) / 2, CAPE.rows - 1);
const collarMiddle = (cape: Cape): Vec3 => pointOf(cape, (CAPE.columns - 1) / 2, 0);

test('in still air the cape hangs down the back from the shoulders', () => {
  const cape = worn(CALM, 4);
  const frame = frameOf(pose, 'chest');
  const fall = sub(hemMiddle(cape), collarMiddle(cape));
  assert.ok(dot(fall, [0, -1, 0]) > CAPE.length * 0.8, `hangs ${dot(fall, [0, -1, 0])} m`);
  assert.ok(dot(sub(hemMiddle(cape), pose.pelvis), frame.forward) < 0, 'the hem must be behind the body');
  for (let column = 0; column < CAPE.columns; column++) {
    assert.ok(length(sub(pointOf(cape, column, 0), collarPoint(pose, acrossOf(column)))) < 1e-3);
  }
});

test('the cloth never passes through the body and never stretches far', () => {
  const frame = frameOf(pose, 'chest');
  for (const wind of [CALM, scale(frame.forward, -17), scale(frame.forward, 17), scale(frame.right, 12)]) {
    const cape = worn(wind, 4);
    for (let row = 1; row < CAPE.rows; row++) {
      for (let column = 0; column < CAPE.columns; column++) {
        assert.ok(distanceToBody(pointOf(cape, column, row)) > -0.004, `row ${row} column ${column} is ${distanceToBody(pointOf(cape, column, row))} m inside`);
      }
    }
    for (let column = 0; column < CAPE.columns; column++) {
      let run = 0;
      for (let row = 1; row < CAPE.rows; row++) run += length(sub(pointOf(cape, column, row), pointOf(cape, column, row - 1)));
      assert.ok(run < CAPE.length * 1.25 && run > CAPE.length * 0.8, `column ${column} is ${run} m long`);
    }
    assert.ok(cape.positions().every(Number.isFinite));
  }
});

test('a wind from the front streams the cape out behind, and a gale lifts it higher than a breeze', () => {
  const frame = frameOf(pose, 'chest');
  const lift = (speed: number): number => dot(sub(hemMiddle(worn(scale(frame.forward, -speed), 5)), collarMiddle(worn(CALM, 0))), [0, 1, 0]);
  const reach = dot(sub(hemMiddle(worn(scale(frame.forward, -17), 5)), pose.chest), frame.forward);
  assert.ok(reach < -0.5, `hem only ${reach} m behind`);
  assert.ok(lift(17) > lift(4) + 0.15, `gale ${lift(17)}, breeze ${lift(4)}`);
});

test('running makes its own wind', () => {
  const frame = frameOf(pose, 'chest');
  const run = worn(CALM, 4, (elapsed) => standingAt(scale(frame.forward, 7 * elapsed)));
  const body = standingAt(scale(frame.forward, 7 * 4));
  assert.ok(dot(sub(hemMiddle(run), body.chest), frame.forward) < -0.45);
});

test('a wind from behind wraps the cape against the back instead of through it', () => {
  const frame = frameOf(pose, 'chest');
  const cape = worn(scale(frame.forward, 12), 4);
  assert.ok(dot(sub(hemMiddle(cape), pose.pelvis), frame.forward) < 0.35);
  assert.ok(distanceToBody(pointOf(cape, 5, 6)) < 0.12, 'mid back should lie close to the body');
});

test('the cape lands on the ground and stays above it', () => {
  const low = Object.fromEntries(Object.entries(pose).map(([joint, point]) => [joint, add(point, [0, -0.9, 0])])) as BodyPose;
  const cape = createCape(low);
  for (let step = 0; step < 240; step++) cape.step(low, { wind: CALM, floor: SPHERE_RADIUS }, STEP);
  for (let index = CAPE.columns; index < CAPE_POINTS; index++) {
    const at = cape.positions().subarray(index * 3, index * 3 + 3);
    assert.ok(Math.hypot(at[0]!, at[1]!, at[2]!) >= SPHERE_RADIUS + 0.019);
  }
});

test('a body that jumps across the world takes its cape along', () => {
  const cape = worn(CALM, 1);
  const far = standingAt([400, 0, 0]);
  cape.step(far, { wind: CALM, floor: 0 }, STEP);
  assert.ok(length(sub(hemMiddle(cape), far.pelvis)) < 1.5);
});

test('pushing a point out of the body leaves it on the surface', () => {
  const inside = add(pose.chest, [0.01, 0, -0.02]);
  assert.ok(distanceToBody(pushedOut(inside, pose)) > CAPE.thickness - 0.03);
  const outside = add(pose.chest, [0, 0, -1]);
  assert.deepEqual(pushedOut(outside, pose), outside);
});

test('the mesh is a full grid of triangles with a normal and a cloth coordinate per point', () => {
  const indices = capeIndices();
  assert.equal(indices.length, CAPE_INDEX_COUNT);
  assert.ok(indices.every((index) => index < CAPE_POINTS));
  const packed = packCape(worn(CALM, 1).positions(), new Float32Array(CAPE_POINTS * CAPE_VERTEX_FLOATS));
  for (let index = 0; index < CAPE_POINTS; index++) {
    const normal = packed.subarray(index * CAPE_VERTEX_FLOATS + 3, index * CAPE_VERTEX_FLOATS + 6);
    assert.ok(Math.abs(Math.hypot(normal[0]!, normal[1]!, normal[2]!) - 1) < 1e-4);
  }
  assert.equal(packed[(CAPE_POINTS - 1) * CAPE_VERTEX_FLOATS + 6], 1);
  assert.equal(packed[(CAPE_POINTS - 1) * CAPE_VERTEX_FLOATS + 7], 1);
  assert.ok(normalize([packed[3]!, packed[4]!, packed[5]!]).every(Number.isFinite));
});

const figure = parseFigureMesh(new Uint8Array(readFileSync('assets/figure.bin')));

function skinClearance(point: Vec3, body: BodyPose): number {
  return Math.min(
    ...BODY_CAPSULES.map((capsule) => {
      const from = body[capsule.from];
      const along = sub(body[capsule.to], from);
      const span = dot(along, along);
      const share = span < 1e-9 ? 0 : Math.min(1, Math.max(0, dot(sub(point, from), along) / span));
      return length(sub(point, add(from, scale(along, share)))) - capsule.radius;
    }),
  );
}

test('the shapes the cape collides with cover every vertex of the body mesh', () => {
  const frames = boneDualQuaternions(FIGURE_REST);
  let deepest = 0;
  for (let vertex = 0; vertex < figure.vertexCount; vertex++) {
    const base = vertex * FIGURE_VERTEX_BYTES;
    const influence = { bones: figure.attributes.subarray(base + 4, base + 8), weights: Array.from(figure.attributes.subarray(base + 8, base + 12), (weight) => weight / 255) };
    const skin = skinVertex(frames, influence, [figure.positions[vertex * 3]!, figure.positions[vertex * 3 + 1]!, figure.positions[vertex * 3 + 2]!]);
    deepest = Math.max(deepest, skinClearance(skin, FIGURE_REST));
  }
  assert.ok(deepest <= 1e-3, `a vertex sticks ${deepest} m out of the collision shapes`);
});

function clothSamples(cape: Cape): Vec3[] {
  const field = cape.positions();
  const at = (index: number): Vec3 => [field[index * 3]!, field[index * 3 + 1]!, field[index * 3 + 2]!];
  const indices = capeIndices();
  const samples: Vec3[] = [];
  for (let corner = (CAPE.columns - 1) * 6; corner < indices.length; corner += 3) {
    const [a, b, c] = [at(indices[corner]!), at(indices[corner + 1]!), at(indices[corner + 2]!)];
    const middle = (p: Vec3, q: Vec3): Vec3 => scale(add(p, q), 0.5);
    samples.push(a, b, c, middle(a, b), middle(b, c), middle(c, a), scale(add(a, add(b, c)), 1 / 3));
  }
  return samples;
}

function deepestCloth(cape: Cape, body: BodyPose): number {
  return Math.min(...clothSamples(cape).map((sample) => skinClearance(sample, body)));
}

test('no part of the cloth surface, not only its points, enters a standing body in any wind', () => {
  const frame = frameOf(pose, 'chest');
  for (const wind of [CALM, scale(frame.forward, -17), scale(frame.forward, 17), scale(frame.right, 12), scale(frame.right, -12)]) {
    const cape = createCape(pose);
    for (let elapsed = 0; elapsed < 4; elapsed += STEP) {
      cape.step(pose, { wind, floor: SPHERE_RADIUS }, STEP);
      assert.ok(deepestCloth(cape, pose) > -1e-3, `wind ${wind} at ${elapsed}s: cloth ${deepestCloth(cape, pose)} m inside the body`);
    }
  }
});

test('walking, sprinting and turning never put the body through the cape', () => {
  const simulation = createSimulation(FLAT);
  const paces = [
    { forward: PACES.walk, turn: 0 },
    { forward: PACES.sprint, turn: 0 },
    { forward: PACES.sprint, turn: 1.5 },
    { forward: PACES.jog, turn: -2 },
    { forward: 0, turn: 0 },
  ];
  for (const [index, intent] of paces.entries()) {
    simulation.wind.blowHard(index % 2 === 1);
    for (let step = 0; step < 150; step++) {
      simulation.step(intent, STEP);
      const deepest = deepestCloth(simulation.cape, simulation.body());
      assert.ok(deepest > -1e-3, `pace ${index} step ${step}: cloth ${deepest} m inside the body`);
    }
  }
});

test('the cape stays behind the body, so it cannot be trapped in front of an arm', () => {
  const frame = frameOf(pose, 'chest');
  const cape = worn(scale(frame.forward, 17), 4);
  const plane = backPlaneOf(pose);
  for (let row = 1; row < CAPE.rows; row++) {
    for (let column = 0; column < CAPE.columns; column++) {
      assert.ok(dot(sub(pointOf(cape, column, row), plane.origin), plane.forward) <= 1e-6, `row ${row} column ${column} is in front of the body`);
    }
  }
});
