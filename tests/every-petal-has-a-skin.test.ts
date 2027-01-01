/** @central No flower is left plain: every mesh that builds petals names the shader that paints them, and that shader wears the skin of a petal. Petals of gold or silk are CARVED. */
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GROWTH_FLOATS, leaf, newGrowth } from '../src/engine/mesh/cave/growth-shapes.ts';

const MESHES = 'src/engine/mesh/';
const SHADERS = 'src/engine/gpu/shaders/';
const PETAL = /\b(?:petals?|blossoms?|lotus|\w*flower)\b/i;
const WEARS = /\b(?:FLOWER_SKIN_WGSL|FLOWER_SHAPE_WGSL|livingPetal)\b/;
const PAINTED_BY: Readonly<Record<string, string>> = {
  'airship/airship-pieces-mesh.ts': 'airship',
  'cave/cave-growth.ts': 'cave-growth',
  'cave/growth-shapes.ts': 'cave-growth',
  'flower-mesh.ts': 'flower',
  'forest/tree-model.ts': 'forest',
  'roots/far-garden.ts': 'far-garden',
  'roots/jungle-plants.ts': 'jungle',
  'roots/plant-body.ts': 'jungle',
  'roots/tree-dress.ts': 'jungle',
  'sanctuary/beds.ts': 'sanctuary',
  'sanctuary/brush.ts': 'sanctuary',
  'sanctuary/model.ts': 'sanctuary',
  'sanctuary/tree.ts': 'sanctuary',
  'sanctuary/vines.ts': 'sanctuary',
  'temple-moss.ts': 'flower',
  'wildflower-mesh.ts': 'wildflower',
  'woodland/bushes.ts': 'wood-plants',
  'woodland/models.ts': 'wood-plants',
  'woodland/parts.ts': 'wood-plants',
  'woodland/plants.ts': 'wood-plants',
};
const CARVED = ['temple-hall.ts'];

const codeOf = (path: string): string => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const petalled = globSync(`${MESHES}**/*.ts`).filter((path) => PETAL.test(codeOf(path))).map((path) => path.slice(MESHES.length)).sort();

test('every mesh with petals says who paints it', () => {
  assert.deepEqual(petalled, [...Object.keys(PAINTED_BY), ...CARVED].sort());
});

test('whoever paints petals wears the skin of a petal', () => {
  const plain = Object.values(PAINTED_BY).filter((shader) => !WEARS.test(codeOf(`${SHADERS}${shader}.wgsl.ts`)));
  assert.deepEqual(plain, []);
});

test('a bent leaf of a cave has no gaps where it bends', () => {
  const growth = newGrowth();
  const spine = [[0, 0, 0], [1, 0.5, 0], [2, 0.4, 0], [3, -0.4, 0]] as const;
  leaf(growth, spine, () => 0.3, [0, 0, 1], () => 0, () => 0);
  const spots = Array.from({ length: growth.data.length / GROWTH_FLOATS }, (_, corner) => growth.data.slice(corner * GROWTH_FLOATS, corner * GROWTH_FLOATS + 3).map((metres) => metres.toFixed(6)).join());
  assert.equal(new Set(spots).size, spine.length * 3);
});
