import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FINER_JOINTS, withFinerJoints } from '../scripts/finer-joints.mjs';
import { SIDES } from '../src/engine/body/anatomy.ts';
import { FEMALE_REST } from '../src/engine/body/female-rig.ts';
import { firstVertexAtEachSpot, parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { distanceBetween, mix, type Vec3 } from '../src/engine/math/vec3.ts';

const mesh = parseFigureMesh(readFileSync(new URL('../assets/figure-female.bin', import.meta.url)));
const spots = firstVertexAtEachSpot(mesh);
const at = (v: number): Vec3 => [mesh.positions[v * 3]!, mesh.positions[v * 3 + 1]!, mesh.positions[v * 3 + 2]!];
const edges = Array.from({ length: mesh.indexCount }, (_, k) => [spots[mesh.indices[k]!]!, spots[mesh.indices[k % 3 === 2 ? k - 2 : k + 1]!]!] as const);
const NEARLY_ALL = 0.95;
const LONGEST = { elbow: 0.026, wrist: 0.021, shoulder: 0.028 } as const;

for (const place of ['elbow', 'wrist', 'shoulder'] as const) for (const side of SIDES) {
  test(`the skin around ${place}${side} is fine enough to bend round`, () => {
    const lengths = edges.map(([a, b]) => [at(a), at(b)] as const)
      .filter(([a, b]) => distanceBetween(mix(a, b, 0.5), FEMALE_REST[`${place}${side}`]) < FINER_JOINTS.around[place].within)
      .map(([a, b]) => distanceBetween(a, b)).sort((a, b) => a - b);
    const edge = lengths[Math.floor(lengths.length * NEARLY_ALL)]!;
    assert.ok(edge < LONGEST[place], `one edge in twenty is over ${(edge * 1000).toFixed(1)} mm long`);
  });
}

test('a sheet split around one joint stays whole: no crack, no lost area and weights that still add up to one', () => {
  const SIDE = 6;
  const vertices = Array.from({ length: SIDE * SIDE }, (_, k) => ({ point: [(k % SIDE) * 0.03, Math.floor(k / SIDE) * 0.03, 0], uv: [0, 0], weights: [k / 36, 1 - k / 36] }));
  const triangles = Array.from({ length: (SIDE - 1) ** 2 }, (_, k) => Math.floor(k / (SIDE - 1)) * SIDE + (k % (SIDE - 1))).flatMap((a) => [[a, a + 1, a + SIDE + 1], [a, a + SIDE + 1, a + SIDE]]);
  const finer = withFinerJoints({ vertices, triangles }, { elbowL: [0, 0, 0] }, 24000);
  assert.ok(finer.triangles.length > triangles.length);
  const uses = new Map<string, number>();
  let area = 0;
  for (const corners of finer.triangles) {
    corners.forEach((corner: number, k: number) => {
      const key = [corner, corners[(k + 1) % 3]!].sort((a, b) => a - b).join();
      uses.set(key, (uses.get(key) ?? 0) + 1);
    });
    const [a, b, c] = corners.map((corner: number) => finer.vertices[corner]!.point) as [number[], number[], number[]];
    area += ((b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!)) / 2;
  }
  const rim = [...uses].filter(([, count]) => count === 1).map(([key]) => key.split(',').map((v) => finer.vertices[Number(v)]!.point));
  assert.ok(rim.every((ends) => [0, 1].some((axis) => [0, 0.15].some((edge) => ends.every((point) => Math.abs(point[axis]! - edge) < 1e-9)))), 'an edge inside the sheet has only one triangle');
  assert.ok(Math.abs(area - 0.15 ** 2) < 1e-9, `area ${area}`);
  finer.vertices.forEach(({ weights }) => assert.ok(Math.abs(weights[0]! + weights[1]! - 1) < 1e-9));
});
