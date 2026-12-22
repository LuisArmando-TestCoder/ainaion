import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SKIRT, SKIRT_NODES, SKIRT_NODE_FLOATS, downOfRow, skirtAnchor, skirtNode } from '../src/engine/body/coat-skirt.ts';
import { parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { add, distanceBetween, dot, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { carriedByTheHips, SKIRT_CLOTH } from '../src/engine/physics/skirt.ts';
import { PACES } from '../src/engine/physics/walker.ts';
import { FLAT } from './support/terrains.ts';

const STEP = 1 / 60;
const FRAMES = 480;
const SLACK = 1e-3;
const SKIN_DEEP = 0.005;
const SQUEEZE = 0.02;
const STRETCH = 0.75;
const NO_DRIFT = 1e-5;
const LEGS = [
  ['hipL', 'kneeL', SKIRT_CLOTH.thigh],
  ['kneeL', 'ankleL', SKIRT_CLOTH.shin],
  ['hipR', 'kneeR', SKIRT_CLOTH.thigh],
  ['kneeR', 'ankleR', SKIRT_CLOTH.shin],
] as const;

function gapToLeg(point: Vec3, top: Vec3, bottom: Vec3): number {
  const along = sub(bottom, top);
  const share = Math.min(1, Math.max(0, dot(sub(point, top), along) / dot(along, along)));
  return distanceBetween(point, add(top, scale(along, share)));
}

test('the skirt grid spans the coat model from hips to hem', () => {
  const coat = parseFigureMesh(new Uint8Array(readFileSync('assets/coat.bin')));
  const bytes = coat.attributes.length / coat.vertexCount;
  const heights = Array.from({ length: coat.vertexCount }, (_, index) => index).filter((index) => coat.attributes[index * bytes]! > 0).map((index) => coat.positions[index * 3 + 1]!);
  assert.ok(Math.abs(Math.max(...heights) - SKIRT.top) < 0.02, `the skirt starts at ${Math.max(...heights).toFixed(3)}`);
  assert.ok(Math.abs(Math.min(...heights) - SKIRT.hem) < 0.02, `the hem is at ${Math.min(...heights).toFixed(3)}`);
});

Object.entries({ walk: PACES.walk, jog: PACES.jog, sprint: PACES.sprint }).forEach(([name, pace]) => {
  test(`at a ${name} the skirt stays off the legs, keeps its length and stays within its drift limit`, () => {
    const simulation = createSimulation(FLAT);
    let moved = 0;
    for (let frame = 0; frame < FRAMES; frame++) {
      simulation.step({ forward: pace, turn: 0 }, STEP);
      const body = simulation.body();
      const carried = carriedByTheHips(body);
      const drift = simulation.skirt.drift();
      const nodes = carried.map((at, node) => add(at, [...drift.subarray(node * SKIRT_NODE_FLOATS, node * SKIRT_NODE_FLOATS + 3)] as unknown as Vec3));
      for (let node = 0; node < SKIRT_NODES; node++) {
        const row = Math.floor(node / SKIRT.columns);
        const column = node % SKIRT.columns;
        const drifted = distanceBetween(nodes[node]!, carried[node]!);
        moved = Math.max(moved, drifted);
        assert.ok(drifted <= SKIRT_CLOTH.driftAtHem * downOfRow(row) + SLACK, `row ${row} drifted ${drifted.toFixed(3)} m`);
        if (row === 0) {
          assert.ok(drifted < NO_DRIFT, 'the waist left the hips');
          continue;
        }
        const gaps = LEGS.map(([from, to, reach]) => ({ to, reach, gap: gapToLeg(nodes[node]!, body[from], body[to]) }));
        const pinnedByTheLimit = drifted >= SKIRT_CLOTH.driftAtHem * downOfRow(row) - SLACK;
        const squeezedBetweenLegs = gaps.filter(({ gap, reach }) => gap < reach + SQUEEZE).length > 1;
        gaps.forEach(({ to, reach, gap }) => {
          assert.ok(gap >= reach - SKIN_DEEP || pinnedByTheLimit || squeezedBetweenLegs, `frame ${frame}: a node of row ${row} is ${gap.toFixed(3)} m from the ${to} bone, inside ${reach}`);
        });
        const rest = distanceBetween(skirtAnchor(column, row), skirtAnchor(column, row - 1));
        const long = distanceBetween(nodes[node]!, nodes[skirtNode(column, row - 1)]!);
        assert.ok(long <= rest * (1 + STRETCH) + SKIRT_CLOTH.driftAtHem * (downOfRow(row) - downOfRow(row - 1)), `row ${row} stretched to ${long.toFixed(3)} of ${rest.toFixed(3)} m`);
      }
    }
    assert.ok(moved > 0.02, `the skirt never moved (${moved.toFixed(4)} m)`);
  });
});
