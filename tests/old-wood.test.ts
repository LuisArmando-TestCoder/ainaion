/** @central Old wood has lost its shine and shows no repeating pattern: the shaders that paint wood take the dry light, the aging is read from noise bent by noise and never from a wave alone, and no cushion of moss hangs over the edge of what it grows on. */
import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mountainWorksWgsl } from '../src/engine/gpu/shaders/mountain-works.wgsl.ts';
import { OLD_WOOD, OLD_WOOD_WGSL } from '../src/engine/gpu/shaders/old-wood.wgsl.ts';
import { templeWgsl } from '../src/engine/gpu/shaders/temple.wgsl.ts';
import { timberWgsl } from '../src/engine/gpu/shaders/timber.wgsl.ts';
import { courtMasses } from '../src/engine/mesh/temple-courts.ts';
import { mossTufts } from '../src/engine/mesh/temple-moss.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { buildPlanet, GARDEN_FURNITURE, TORII_PARTS, templeOn } from '../src/engine/world/index.ts';

test('stairs, bridges, fences and the wood of the temple are lit without polish', () => {
  assert.match(timberWgsl(firstPlan(7)), /let lit = drySurface\(/);
  assert.match(mountainWorksWgsl(firstPlan(7)), /agedWood\([^;]*;\s*return vec4f\(drySurface\(/);
  const temple = templeWgsl(firstPlan(7));
  assert.match(temple, /agedPaint\([\s\S]*agedBoards\([\s\S]*agedWood\([\s\S]*isDry = true/);
  assert.match(temple, /surfaceLight\([^;]*select\(1\.0, 0\.0, isDry\)\)/);
});

test('the wood of the gardens is old wood, its grain up the posts and along the beams', () => {
  const matters = (parts: readonly { readonly matter: string }[]): ReadonlySet<string> => new Set(parts.map(({ matter }) => matter));
  assert.deepEqual(matters(GARDEN_FURNITURE.bench.parts), new Set(['beam', 'post']));
  assert.deepEqual(matters(GARDEN_FURNITURE.fence.parts), new Set(['post', 'beam']));
  assert.ok(matters(TORII_PARTS).has('painted post') && matters(TORII_PARTS).has('painted beam'));
});

test('silver, bare wood and bark are all quieter than new timber, and every wave of the grain is bent by noise', () => {
  for (const colour of [OLD_WOOD.silver, OLD_WOOD.heart, OLD_WOOD.barkSilver, OLD_WOOD.barkBrown]) assert.ok(Math.max(...colour) < 0.2);
  const waves = OLD_WOOD_WGSL.match(/sin\([^;]*;/g) ?? [];
  assert.ok(waves.length > 0);
  assert.ok(waves.every((wave) => wave.includes('figure')));
});

test('no cushion of moss hangs in the air: something lies close under its middle and it keeps to the temple', () => {
  const temple = templeOn(buildPlanet(7))!;
  const tufts = mossTufts(temple);
  assert.ok(tufts.length > 120);
  const data = courtMasses(temple);
  const faces = Array.from({ length: data.length / (3 * WORK_VERTEX_FLOATS) }, (_, face) => [0, 1, 2].map((corner) => data.subarray((face * 3 + corner) * WORK_VERTEX_FLOATS, (face * 3 + corner) * WORK_VERTEX_FLOATS + 3)));
  const topUnder = (x: number, z: number, y: number): number => {
    let best = -Infinity;
    for (const [a, b, c] of faces) {
      const area = (b![0]! - a![0]!) * (c![2]! - a![2]!) - (c![0]! - a![0]!) * (b![2]! - a![2]!);
      if (Math.abs(area) < 1e-9) continue;
      const v = ((b![0]! - a![0]!) * (z - a![2]!) - (x - a![0]!) * (b![2]! - a![2]!)) / area;
      const u = ((x - a![0]!) * (c![2]! - a![2]!) - (c![0]! - a![0]!) * (z - a![2]!)) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const height = a![1]! + u * (b![1]! - a![1]!) + v * (c![1]! - a![1]!);
      if (height < y + 0.25) best = Math.max(best, height);
    }
    return best;
  };
  for (const { at, out, reach } of tufts) {
    const steep = Math.sqrt(1 - out[1] ** 2) / out[1];
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const hangs = at[1] - topUnder(at[0] + x * reach * 0.4, at[2] + z * reach * 0.4, at[1]);
      assert.ok(hangs < 0.12 + steep * reach, `${at.join(' ')} hangs ${hangs}`);
    }
  }
});
