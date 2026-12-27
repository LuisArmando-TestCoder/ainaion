import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groundBelowPatiently } from '../src/engine/mesh/roots/ground-below.ts';
import { JUNGLE_ROW_FLOATS, sowJunglePatiently } from '../src/engine/mesh/roots/jungle-sown.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { isGiant, JUNGLE_LAND, plainAt } from '../src/engine/world/index.ts';
import { GROUND_SAMPLES } from '../src/engine/world/roots/jungle.ts';

const RIVER = { middle: 330, half: 14, deep: 9 } as const;
const [step, across] = [4, 80];
const groundAt = (x: number, z: number): number => plainAt(x, z) - RIVER.deep * Math.max(0, 1 - Math.abs(x - RIVER.middle) / RIVER.half);

const [corners, normals] = [new Float32Array(across * across * 3), new Float32Array(across * across * 3)];
const triangles: number[] = [];
for (let row = 0; row < across; row++) for (let column = 0; column < across; column++) {
  const at = row * across + column;
  const [x, z] = [200 + column * step, 60 + row * step];
  corners.set([x, groundAt(x, z), z], at * 3);
  normals.set([0, 1, 0], at * 3);
  if (row && column) triangles.push(at, at - 1, at - across, at - 1, at - across - 1, at - across);
}
const solid = { corners, normals, triangles: Uint32Array.from(triangles) };

test('the ground is read off the triangles one walks on, river beds and all', () => {
  const below = hurried(groundBelowPatiently(solid));
  for (const [x, z] of [[RIVER.middle, 150], [RIVER.middle + 5, 203], [260, 121]] as const) assert.ok(Math.abs(below(x, groundAt(x, z), z) - groundAt(x, z)) < 1.5, `${x}, ${z}`);
});

test('no giant stands where the ground falls away under its buttresses, and its roots know how deep the bed lies', () => {
  const { rows, runs } = hurried(sowJunglePatiently(solid, []));
  const giants = runs.filter(({ kind }) => isGiant(kind)).flatMap(({ first, count }) => Array.from({ length: count }, (_, index) => rows.subarray((first + index) * JUNGLE_ROW_FLOATS, (first + index + 1) * JUNGLE_ROW_FLOATS)));
  assert.ok(giants.length > 20);
  for (const giant of giants) {
    const [x, y, z, , size] = giant as unknown as [number, number, number, number, number];
    for (let sample = 0; sample < GROUND_SAMPLES.turns * GROUND_SAMPLES.rings.length; sample++) {
      const metres = JUNGLE_LAND.rootsReach * size * GROUND_SAMPLES.rings[Math.floor(sample / GROUND_SAMPLES.turns)]!;
      const turn = ((sample % GROUND_SAMPLES.turns) / GROUND_SAMPLES.turns) * 2 * Math.PI;
      const there = [x + Math.cos(turn) * metres, z + Math.sin(turn) * metres] as const;
      const lies = giant[12 + sample]!;
      assert.ok(Math.abs(lies - Math.max(-JUNGLE_LAND.hangsUnder, groundAt(...there) - y)) < 1.6, `${there.join()}: ${lies}`);
      if (sample < GROUND_SAMPLES.turns) assert.ok(Math.abs(lies) < JUNGLE_LAND.dropsUnder);
    }
  }
});
