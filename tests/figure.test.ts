import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { targetPose } from '../src/engine/anim/gait.ts';
import { BONES, JOINTS, PARENT, REST_POSE, SIDES, STATURE, type BodyPose, type Joint } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { parseFigureMesh, FIGURE_VERTEX_BYTES, restNormals } from '../src/engine/body/figure-mesh.ts';
import { ROBE, robeShape, sleeveFlareOf } from '../src/engine/body/robe-shape.ts';
import { FIGURE_BONES, FIGURE_REST } from '../src/engine/body/figure-rig.ts';
import { boneDualQuaternions, boneTransforms, skinVertex, type Influence } from '../src/engine/body/skinning.ts';
import { DUAL_QUATERNION_FLOATS } from '../src/engine/math/dual-quaternion.ts';
import { bent, RANGE_OF_MOTION, standing } from './support/range-of-motion.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';

const mesh = parseFigureMesh(new Uint8Array(readFileSync('assets/figure.bin')));

test('the figure skeleton is the ragdoll skeleton, bone for bone', () => {
  assert.deepEqual(FIGURE_BONES, JOINTS.filter((joint) => PARENT[joint] !== null));
});

test('the imported mesh is laptop-sized and every vertex is bound to real bones with full weight', () => {
  assert.ok(mesh.indexCount / 3 <= 24000, `${mesh.indexCount / 3} triangles`);
  assert.ok(mesh.indices.every((index) => index < mesh.vertexCount));
  for (let v = 0; v < mesh.vertexCount; v++) {
    const base = v * FIGURE_VERTEX_BYTES;
    const bones = mesh.attributes.subarray(base + 4, base + 8);
    const weights = mesh.attributes.subarray(base + 8, base + 12);
    assert.ok(bones.every((bone) => bone < FIGURE_BONES.length));
    assert.equal(weights.reduce((sum, weight) => sum + weight, 0), 255);
  }
});

const restPoint = (v: number): Vec3 => [mesh.positions[v * 3]!, mesh.positions[v * 3 + 1]!, mesh.positions[v * 3 + 2]!];
const influenceOf = (v: number): Influence => ({
  bones: mesh.attributes.subarray(v * FIGURE_VERTEX_BYTES + 4, v * FIGURE_VERTEX_BYTES + 8),
  weights: Array.from(mesh.attributes.subarray(v * FIGURE_VERTEX_BYTES + 8, v * FIGURE_VERTEX_BYTES + 12), (w) => w / 255),
});

function skinned(pose: BodyPose): Vec3[] {
  const frames = boneDualQuaternions(pose);
  return Array.from({ length: mesh.vertexCount }, (_, v) => skinVertex(frames, influenceOf(v), restPoint(v)));
}

function linearBlendSkinned(pose: BodyPose): Vec3[] {
  const transforms = boneTransforms(pose);
  return Array.from({ length: mesh.vertexCount }, (_, v) => {
    const { bones, weights } = influenceOf(v);
    const p = restPoint(v);
    let sum: Vec3 = [0, 0, 0];
    for (let k = 0; k < bones.length; k++) {
      const { rotation: m, translation: t } = transforms[bones[k]!]!;
      const moved: Vec3 = [m[0]! * p[0] + m[3]! * p[1] + m[6]! * p[2] + t[0], m[1]! * p[0] + m[4]! * p[1] + m[7]! * p[2] + t[1], m[2]! * p[0] + m[5]! * p[1] + m[8]! * p[2] + t[2]];
      sum = add(sum, scale(moved, weights[k]!));
    }
    return sum;
  });
}

const LOCAL_RADIUS = 0.12;

function localVolume(points: readonly Vec3[], centre: Vec3, triangles: readonly number[]): number {
  return triangles.reduce((sum, t) => {
    const [a, b, c] = [0, 1, 2].map((k) => sub(points[mesh.indices[t + k]!]!, centre)) as [Vec3, Vec3, Vec3];
    return sum + dot(a, cross(b, c)) / 6;
  }, 0);
}

function trianglesNear(joint: Joint): number[] {
  const centre = FIGURE_REST[joint];
  const near: number[] = [];
  for (let t = 0; t < mesh.indexCount; t += 3) {
    if ([0, 1, 2].every((k) => length(sub(restPoint(mesh.indices[t + k]!), centre)) < LOCAL_RADIUS)) near.push(t);
  }
  return near;
}

function edgeStretch(before: readonly Vec3[], after: readonly Vec3[]): { readonly p99: number; readonly p999: number } {
  const ratios: number[] = [];
  for (let t = 0; t < mesh.indexCount; t += 3) {
    for (let k = 0; k < 3; k++) {
      const i = mesh.indices[t + k]!;
      const j = mesh.indices[t + ((k + 1) % 3)]!;
      const rest = length(sub(before[i]!, before[j]!));
      if (rest < 1e-3) continue;
      const ratio = length(sub(after[i]!, after[j]!)) / rest;
      ratios.push(Math.max(ratio, 1 / ratio));
    }
  }
  ratios.sort((a, b) => a - b);
  return { p99: ratios[Math.floor(ratios.length * 0.99)]!, p999: ratios[Math.floor(ratios.length * 0.999)]! };
}

test('the rest pose skins to itself', () => {
  const frames = boneDualQuaternions(FIGURE_REST);
  for (let bone = 0; bone < FIGURE_BONES.length; bone++) {
    const identity = [0, 0, 0, 1, 0, 0, 0, 0];
    identity.forEach((value, i) => assert.ok(Math.abs(Math.abs(frames[bone * DUAL_QUATERNION_FLOATS + i]!) - value) < 1e-6));
  }
});

test('each bone carries its rest joints onto the posed joints', () => {
  const pose = targetPose(0.3, 1.2, (_side, forward) => 0.3 * forward);
  const frames = boneDualQuaternions(pose);
  FIGURE_BONES.forEach((child, bone) => {
    const parent = PARENT[child]!;
    const only: Influence = { bones: [bone], weights: [1] };
    assert.ok(length(sub(skinVertex(frames, only, FIGURE_REST[parent]), pose[parent])) < 1e-5, `${child} start`);
    const restLength = length(sub(FIGURE_REST[child], FIGURE_REST[parent]));
    const expected = add(pose[parent], scale(normalize(sub(pose[child], pose[parent])), restLength));
    assert.ok(length(sub(skinVertex(frames, only, FIGURE_REST[child]), expected)) < 1e-5, `${child} end`);
  });
});

test('a walking pose keeps every skinned vertex attached to the body', () => {
  const pose = targetPose(0.15, 1.25);
  const points = skinned(pose);
  const farthest = Math.max(...points.filter((_, v) => v % 7 === 0).map((p) => Math.min(...JOINTS.map((joint) => length(sub(p, pose[joint]))))));
  assert.ok(farthest < 0.35, `a vertex drifted ${farthest.toFixed(2)} m from every joint`);
});

const THIGHS: ReadonlySet<Joint> = new Set(['kneeL', 'kneeR', 'hipL', 'hipR']);

test('no triangle ties one limb to another except where the thighs meet, so a hand resting on a thigh cannot drag skin with it', () => {
  const limbOf = (bone: number): string | undefined => {
    const name = FIGURE_BONES[bone]!;
    if (/^(elbow|wrist|hand)/.test(name)) return `arm${name.at(-1)}`;
    if (/^(knee|ankle|toe)/.test(name)) return `leg${name.at(-1)}`;
    return undefined;
  };
  for (let t = 0; t < mesh.indexCount; t += 3) {
    const bones = [0, 1, 2].map((k) => mesh.attributes[mesh.indices[t + k]! * FIGURE_VERTEX_BYTES + 4]!);
    if (bones.every((bone) => THIGHS.has(FIGURE_BONES[bone]!))) continue;
    const limbs = bones.map(limbOf).filter((limb) => limb !== undefined);
    assert.ok(new Set(limbs).size <= 1, `triangle ${t / 3} spans ${[...new Set(limbs)].join(' and ')}`);
  }
});

for (const bend of RANGE_OF_MOTION) {
  test(`${bend.name}: flesh keeps its volume and skin stretches smoothly, across everyday and full range`, () => {
    const base = standing();
    const before = skinned(base);
    const near = trianglesNear(bend.pivot);
    const restVolume = localVolume(before, base[bend.pivot], near);
    for (const [fraction, volumeBand, p99, p999] of [[0.6, 0.26, 1.35, 4], [1, 0.46, 1.55, 7]] as const) {
      const pose = bent(base, bend, fraction);
      const after = skinned(pose);
      const volume = localVolume(after, pose[bend.pivot], near) / restVolume;
      const linear = localVolume(linearBlendSkinned(pose), pose[bend.pivot], near) / restVolume;
      assert.ok(Math.abs(volume - 1) < volumeBand, `volume ${volume.toFixed(2)} of rest at ${fraction * 100}%`);
      if (fraction === 1) assert.ok(Math.abs(volume - 1) <= Math.abs(linear - 1), `blended skinning kept ${volume.toFixed(2)}, linear blending alone ${linear.toFixed(2)}`);
      const stretch = edgeStretch(before, after);
      assert.ok(stretch.p99 < p99 && stretch.p999 < p999, `edges stretch ${stretch.p99.toFixed(2)}x (p99), ${stretch.p999.toFixed(2)}x (p99.9) at ${fraction * 100}%`);
    }
  });
}

test("the skeleton is the creature's own: rest pose, limb lengths and neutral angles all come from the model", () => {
  BONES.forEach(([from, to]) => assert.ok(Math.abs(distanceBetween(REST_POSE[from], REST_POSE[to]) - distanceBetween(FIGURE_REST[from], FIGURE_REST[to])) < 1e-9, `${from}-${to} changed length`));
  JOINTS.filter((joint) => !/elbow|wrist|hand/.test(joint)).forEach((joint) => assert.equal(REST_POSE[joint], FIGURE_REST[joint]));
  SIDES.forEach((side) => assert.ok(REST_POSE[`hand${side}`][1] < REST_POSE[`elbow${side}`][1] && REST_POSE[`elbow${side}`][1] < REST_POSE[`shoulder${side}`][1], 'the arms hang at rest'));
  assert.equal(worstExcess(REST_POSE).degrees, 0);
  const tallest = Math.max(...Array.from({ length: mesh.vertexCount }, (_, v) => mesh.positions[v * 3 + 1]!));
  assert.ok(Math.abs(tallest - STATURE) < 1e-3, `mesh stands ${tallest.toFixed(3)} m, stature ${STATURE} m`);
});

test('the robe hangs clear of the body everywhere it is worn, smoother than the body and with sleeves that widen to the wrist', () => {
  const robe = robeShape(mesh);
  const skin = restNormals(mesh);
  const flatness = (normals: Float32Array): number => {
    let agreement = 0;
    for (let t = 0; t < mesh.indexCount; t += 3) {
      const [a, b] = [mesh.indices[t]! * 3, mesh.indices[t + 1]! * 3];
      agreement += normals[a]! * normals[b]! + normals[a + 1]! * normals[b + 1]! + normals[a + 2]! * normals[b + 2]!;
    }
    return agreement / (mesh.indexCount / 3);
  };
  assert.ok(flatness(robe.normals) > flatness(skin), 'the robe shows as much relief as the bare body');
  let widest = 0;
  for (let vertex = 0; vertex < mesh.vertexCount; vertex++) {
    const at = vertex * 3;
    if (Math.hypot(skin[at]!, skin[at + 1]!, skin[at + 2]!) === 0) continue;
    const room = [0, 1, 2].reduce((sum, k) => sum + (robe.positions[at + k]! - mesh.positions[at + k]!) * skin[at + k]!, 0);
    assert.ok(room >= ROBE.leastRoom - 1e-5, `vertex ${vertex} has ${room} m of room`);
    assert.ok(Math.abs(Math.hypot(robe.normals[at]!, robe.normals[at + 1]!, robe.normals[at + 2]!) - 1) < 1e-3);
    if (sleeveFlareOf(mesh, vertex) > 0.9) widest = Math.max(widest, room);
  }
  assert.ok(widest > ROBE.ease + ROBE.sleeveFlare * 0.5, `the sleeve is only ${widest} m off the wrist`);
});
