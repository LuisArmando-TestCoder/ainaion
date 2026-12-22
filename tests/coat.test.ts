import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { ROBE } from '../src/engine/body/robe-shape.ts';
import { FIGURE_BONES, FIGURE_REST } from '../src/engine/body/figure-rig.ts';
import { MOST_CAPSULES } from '../src/engine/gpu/creature-pass.ts';
import { creatureCapsules, DUNE_SKINK } from '../src/engine/life/index.ts';
import { createPopulation, HERD } from '../src/engine/life/population.ts';

const coat = parseFigureMesh(new Uint8Array(readFileSync('assets/coat.bin')));
const BYTES = coat.attributes.length / coat.vertexCount;
const SKIRT = 0;
const BONES = BYTES - 8;
const WEIGHTS = BYTES - 4;
const ARM_BONES = ['elbowL', 'wristL', 'handL', 'elbowR', 'wristR', 'handR'].map((joint) => FIGURE_BONES.indexOf(joint as never));
const OUT_ALONG_THE_ARM = Math.abs(FIGURE_REST.elbowL[0]);
const AROUND_THE_ARM = 0.1;
const FOLLOWS_THE_ARM = 240;
const HALF_BOUND = 128;
const MOST_OF_THE_SLEEVE = 0.97;
const vertices = Array.from({ length: coat.vertexCount }, (_, index) => ({
  at: [...coat.positions.subarray(index * 3, index * 3 + 3)],
  skirt: coat.attributes[index * BYTES + SKIRT],
  bones: [...coat.attributes.subarray(index * BYTES + BONES, index * BYTES + BONES + 4)],
  weights: [...coat.attributes.subarray(index * BYTES + WEIGHTS, index * BYTES + WEIGHTS + 4)],
}));

test('every coat vertex is fully bound to bones the body has', () => {
  vertices.forEach((vertex) => {
    assert.equal(vertex.weights.reduce((sum, weight) => sum + weight, 0), 255);
    vertex.bones.forEach((bone, slot) => assert.ok(vertex.weights[slot] === 0 || bone < FIGURE_BONES.length));
  });
  coat.indices.forEach((index) => assert.ok(index < coat.vertexCount));
});

test('the sleeves ride the arms and nothing else', () => {
  const sleeves = vertices.filter((vertex) => Math.abs(vertex.at[0]) > OUT_ALONG_THE_ARM && Math.abs(vertex.at[1] - FIGURE_REST.elbowL[1]) < AROUND_THE_ARM);
  assert.ok(sleeves.length > 500, `only ${sleeves.length} sleeve vertices`);
  const onArms = (vertex: (typeof vertices)[number]): number => vertex.weights.reduce((sum, weight, slot) => sum + (ARM_BONES.includes(vertex.bones[slot]) ? weight : 0), 0);
  const riding = sleeves.filter((vertex) => onArms(vertex) >= FOLLOWS_THE_ARM).length;
  assert.ok(riding >= sleeves.length * MOST_OF_THE_SLEEVE, `${riding} of ${sleeves.length} sleeve vertices follow the arm`);
  sleeves.forEach((vertex) => assert.ok(onArms(vertex) >= HALF_BOUND, `a sleeve vertex at ${vertex.at.map((v) => v.toFixed(2))} follows the arm by only ${onArms(vertex)}/255`));
});

test('only cloth below the hips is free to move as a skirt, and the hem is the freest', () => {
  const hips = FIGURE_REST.hipL[1];
  vertices.forEach((vertex) => assert.ok(vertex.skirt === 0 || vertex.at[1] < hips + 0.1));
  const hem = vertices.filter((vertex) => vertex.at[1] < hips - 0.3);
  assert.ok(hem.length > 0 && hem.every((vertex) => vertex.skirt > 200));
});

test('every herd that can live at once fits in what the creature pass draws', () => {
  const flat = { under: () => ({ radius: 420, normal: [0, 1, 0] as const }), waterRadius: 0 };
  const one = createPopulation(DUNE_SKINK, 1, [0, 420, 0], flat as never).creatures()[0];
  assert.ok(creatureCapsules(one).length * HERD.count * HERD.places <= MOST_CAPSULES);
});

test('an open coat hides no skin of the torso: only the arms inside its sleeves are left undrawn', () => {
  ROBE.clothed.forEach((joint) => assert.match(joint, /^(elbow|wrist)[LR]$/, `${joint} would be cut out of the body under an open coat`));
});

test('the top of the coat rests on the shoulders: no more than 3 cm of air above the skin there', () => {
  const body = parseFigureMesh(new Uint8Array(readFileSync('assets/figure.bin')));
  const overTheShoulder = (positions: Float32Array, count: number): number => {
    let top = -Infinity;
    for (let index = 0; index < count; index++) {
      const [x, y, z] = [positions[index * 3]!, positions[index * 3 + 1]!, positions[index * 3 + 2]!];
      if (Math.abs(Math.abs(x) - Math.abs(FIGURE_REST.shoulderL[0])) < 0.04 && Math.abs(z - FIGURE_REST.shoulderL[2]) < 0.06) top = Math.max(top, y);
    }
    return top;
  };
  const air = overTheShoulder(coat.positions, coat.vertexCount) - overTheShoulder(body.positions, body.vertexCount);
  assert.ok(air > 0 && air < 0.03, `the coat sits ${(air * 100).toFixed(1)} cm above the shoulder skin`);
});
