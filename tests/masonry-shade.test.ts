/** @central The shade on built stone: it does not sway with the leaves, the turning sun moves it in steps too small to see, and no face of stone shades itself. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { masonryWgsl } from '../src/engine/gpu/shaders/masonry.wgsl.ts';
import { stoneClears, TREE_SHADE, TREE_SHADE_WGSL } from '../src/engine/gpu/shaders/tree-shade.wgsl.ts';
import { turnKeepingShadows } from '../src/engine/world/sun-lens.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const LOWEST = 8;
const SEEN_STEP = 0.06;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;

const bodyOf = (code: string, name: string): string => code.slice(code.indexOf(`fn ${name}(`)).split('\n}\n')[0]!;

test('stone never borrows the swaying shade of the leaves', () => {
  const reaching = bodyOf(masonryWgsl(buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD)), 'lightReaching');
  assert.match(reaching, /stoneShade\(/);
  assert.doesNotMatch(reaching, /treeShade|sunVisibility|standingVisibility/);
  assert.doesNotMatch(bodyOf(TREE_SHADE_WGSL, 'stoneShade') + bodyOf(TREE_SHADE_WGSL, 'treeShadeMoved'), /frame\.camera\.w|sin\(/);
});

test('the shadow of a merlon creeps, it does not leap, from noon to dusk', () => {
  const { stoneSteps, sunTurnsDegrees } = TREE_SHADE;
  for (let height = 90; height >= LOWEST; height--) {
    const turn = turnKeepingShadows(Math.sin(radians(height)), stoneSteps, sunTurnsDegrees[0]);
    const leap = stoneSteps.tall * (1 / Math.tan(radians(height - turn)) - 1 / Math.tan(radians(height)));
    assert.ok(leap < SEEN_STEP, `${(leap * 100).toFixed(1)} cm at ${height} degrees`);
  }
});

test('a face of stone lies clear of its own shade, however low the sun', () => {
  TREE_SHADE.reaches.forEach((reach) => {
    const texel = (2 * reach) / TREE_SHADE.pixels;
    const farthest = texel * (TREE_SHADE.blurTexels * Math.hypot(1, 0.4) + Math.SQRT1_2);
    [3, 10, 30, 60].forEach((height) => {
      const deeper = farthest / Math.tan(radians(height));
      const lifted = stoneClears(reach) / Math.sin(radians(height));
      assert.ok(lifted + TREE_SHADE.bias > deeper, `${reach} m at ${height} degrees`);
    });
  });
});
