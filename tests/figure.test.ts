import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { targetPose } from '../src/engine/anim/gait.ts';
import { JOINTS, PARENT } from '../src/engine/body/anatomy.ts';
import { parseFigureMesh, FIGURE_VERTEX_BYTES } from '../src/engine/body/figure-mesh.ts';
import { FIGURE_BONES, FIGURE_REST } from '../src/engine/body/figure-rig.ts';
import { boneMatrices, MATRIX_FLOATS, skinPoint } from '../src/engine/body/skinning.ts';
import { add, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';

const mesh = parseFigureMesh(new Uint8Array(readFileSync('assets/figure.bin')));

test('the figure skeleton is the ragdoll skeleton, bone for bone', () => {
  assert.deepEqual(FIGURE_BONES, JOINTS.filter((joint) => PARENT[joint] !== null));
});

test('the imported mesh is laptop-sized and every vertex is bound to real bones with full weight', () => {
  assert.ok(mesh.indexCount / 3 <= 20000, `${mesh.indexCount / 3} triangles`);
  assert.ok(mesh.indices.every((index) => index < mesh.vertexCount));
  for (let v = 0; v < mesh.vertexCount; v++) {
    const base = v * FIGURE_VERTEX_BYTES;
    const bones = mesh.attributes.subarray(base + 4, base + 8);
    const weights = mesh.attributes.subarray(base + 8, base + 12);
    assert.ok(bones.every((bone) => bone < FIGURE_BONES.length));
    assert.equal(weights.reduce((sum, weight) => sum + weight, 0), 255);
  }
});

test('the rest pose skins to itself', () => {
  const matrices = boneMatrices(FIGURE_REST);
  for (let bone = 0; bone < FIGURE_BONES.length; bone++) {
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    identity.forEach((value, i) => assert.ok(Math.abs(matrices[bone * MATRIX_FLOATS + i]! - value) < 1e-6));
  }
});

test('each bone carries its rest joints onto the posed joints', () => {
  const pose = targetPose(0.3, 1.2, (_side, forward) => 0.3 * forward);
  const matrices = boneMatrices(pose);
  FIGURE_BONES.forEach((child, bone) => {
    const parent = PARENT[child]!;
    const start = skinPoint(matrices, bone, FIGURE_REST[parent]);
    assert.ok(length(sub(start, pose[parent])) < 1e-5, `${child} start`);
    const end = skinPoint(matrices, bone, FIGURE_REST[child]);
    const restLength = length(sub(FIGURE_REST[child], FIGURE_REST[parent]));
    const expected = add(pose[parent], scale(normalize(sub(pose[child], pose[parent])), restLength));
    assert.ok(length(sub(end, expected)) < 1e-5, `${child} end`);
  });
});

test('a walking pose keeps every skinned vertex attached to the body', () => {
  const pose = targetPose(0.15, 1.25);
  const matrices = boneMatrices(pose);
  let farthest = 0;
  for (let v = 0; v < mesh.vertexCount; v += 7) {
    const point: Vec3 = [mesh.positions[v * 3]!, mesh.positions[v * 3 + 1]!, mesh.positions[v * 3 + 2]!];
    const base = v * FIGURE_VERTEX_BYTES;
    let skinned: Vec3 = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      skinned = add(skinned, scale(skinPoint(matrices, mesh.attributes[base + 4 + k]!, point), mesh.attributes[base + 8 + k]! / 255));
    }
    const nearest = Math.min(...JOINTS.map((joint) => length(sub(skinned, pose[joint]))));
    farthest = Math.max(farthest, nearest);
  }
  assert.ok(farthest < 0.35, `a vertex drifted ${farthest.toFixed(2)} m from every joint`);
});
