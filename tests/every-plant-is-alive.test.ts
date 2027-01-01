/** @central No plant is left plain: every mesh that builds leaves names the shader that paints them, that shader wears the skin of a leaf and lets it age, and no leaf hangs in the air with nothing to hold it. What is called a leaf but never grew is MADE_BY_HAND. */
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { add, dot, length, scale, sub } from '../src/engine/math/vec3.ts';
import { growSmallPlant } from '../src/engine/mesh/roots/jungle-plants.ts';
import { ASIDE_STEPS, JUNGLE_MATTER, JUNGLE_VERTEX_FLOATS, MATTER_STEP } from '../src/engine/mesh/roots/plant-body.ts';
import { BUILDS } from '../src/engine/mesh/woodland/models.ts';
import { createParts, LEAF_FLOATS, SHAPE } from '../src/engine/mesh/woodland/parts.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';

const ENGINE = 'src/engine/';
const LEAF = /\b(?:leaf|leaflets?|fronds?|ferns?|reeds?|bush(?:es)?|shrubs?|ivy|sprouts?|foliage)\b/;
const WEARS = /\b(?:livingLeaf|livingNeedle|leafGrown|FLOWER_SKIN_WGSL|FLOWER_SHAPE_WGSL)\b/;
const AGES = /\b(?:leafAge|agedLeaf|petalInTime|FLOWER_SHAPE_WGSL|FLOWER_BODY_WGSL)\b/;
const PAINTED_BY: Readonly<Record<string, string>> = {
  'mesh/cave/cave-growth.ts': 'cave-growth',
  'mesh/cave/growth-shapes.ts': 'cave-growth',
  'mesh/flower-mesh.ts': 'flower',
  'mesh/forest/greenery.ts': 'forest',
  'mesh/forest/tree-brush.ts': 'forest',
  'mesh/forest/tree-model.ts': 'forest',
  'mesh/forest/tree-recipes.ts': 'forest',
  'mesh/hotel/hotel-mesh.ts': 'hotel',
  'mesh/roots/far-garden.ts': 'far-garden',
  'mesh/roots/jungle-plants.ts': 'jungle',
  'mesh/roots/plant-body.ts': 'jungle',
  'mesh/roots/tree-dress.ts': 'jungle',
  'mesh/sanctuary/beds.ts': 'sanctuary',
  'mesh/sanctuary/brush.ts': 'sanctuary',
  'mesh/sanctuary/growth-rules.ts': 'sanctuary',
  'mesh/sanctuary/seedling.ts': 'sanctuary',
  'mesh/sanctuary/vines.ts': 'sanctuary',
  'mesh/woodland/autumn-oaks.ts': 'wood-plants',
  'mesh/woodland/bushes.ts': 'wood-plants',
  'mesh/woodland/models.ts': 'wood-plants',
  'mesh/woodland/parts.ts': 'wood-plants',
  'mesh/woodland/plants.ts': 'wood-plants',
  'mesh/woodland/trees.ts': 'wood-plants',
  'mesh/woodland/valley-plants.ts': 'wood-plants',
};
const MADE_BY_HAND = ['mesh/cave/book-mesh.ts', 'mesh/roots/far-temple-stones.ts', 'mesh/roots/floating-bodies.ts'];
const SHRUBS = ['red', 'green', 'pink'] as const;
const HELD_WITHIN = 0.02;

const codeOf = (path: string): string => readFileSync(`${ENGINE}${path}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const shaderOf = (name: string): string => codeOf(`gpu/shaders/${name}.wgsl.ts`);
const leaved = globSync(`${ENGINE}mesh/**/*.ts`).map((path) => path.slice(ENGINE.length)).filter((path) => LEAF.test(codeOf(path))).sort();

type Spot = readonly [number, number, number];
interface Stalk {
  readonly from: Spot;
  readonly to: Spot;
}
const spotAt = (data: Float32Array, at: number): Spot => [data[at]!, data[at + 1]!, data[at + 2]!];
const isBlade = (leaves: Float32Array, at: number): boolean => Math.floor(leaves[at + LEAF_FLOATS - 1]!) === SHAPE.blade;

function awayFrom(spot: Spot, { from, to }: Stalk): number {
  const way = sub(to, from);
  const share = Math.min(1, Math.max(0, dot(sub(spot, from), way) / dot(way, way)));
  return length(sub(spot, add(from, scale(way, share))));
}

test('every mesh with leaves says who paints it', () => {
  assert.deepEqual(leaved, [...Object.keys(PAINTED_BY), ...MADE_BY_HAND].sort());
});

test('whoever paints leaves wears the skin of a leaf and lets it age', () => {
  const plain = [...new Set([...Object.values(PAINTED_BY), 'solid-draw'])].filter((shader) => !WEARS.test(shaderOf(shader)) || !AGES.test(shaderOf(shader)));
  assert.deepEqual(plain, []);
});

test('every leaf of a shrub grows on a twig', () => {
  for (const kind of SHRUBS) {
    const parts = createParts();
    BUILDS[kind](parts, diceOf(5, 1), 0);
    const leaves = parts.leaves();
    const rows = Array.from({ length: leaves.length / LEAF_FLOATS }, (_, leaf) => leaf * LEAF_FLOATS);
    const twigs = rows.filter((at) => isBlade(leaves, at)).map((at): Stalk => ({ from: spotAt(leaves, at), to: add(spotAt(leaves, at), scale(spotAt(leaves, at + 4), leaves[at + 3]!)) }));
    const loose = rows.filter((at) => !isBlade(leaves, at) && !twigs.some((twig) => awayFrom(spotAt(leaves, at), twig) < HELD_WITHIN));
    assert.ok(twigs.length > 0, kind);
    assert.deepEqual(loose, [], kind);
  }
});

test('a giant leaf of the jungle has ribs to lay its veins along', () => {
  const vertices = new Uint8Array(growSmallPlant('parasol', true).vertices);
  const asides = new Set<number>();
  for (let at = 28; at < vertices.length; at += JUNGLE_VERTEX_FLOATS * 4) if (Math.floor(vertices[at]! / MATTER_STEP) === JUNGLE_MATTER.leaf) asides.add((vertices[at]! % MATTER_STEP) - ASIDE_STEPS);
  assert.ok(asides.has(ASIDE_STEPS) && asides.has(-ASIDE_STEPS) && asides.has(0));
});

test('what a blade of grass carries beside its paint is read in one place only', () => {
  const readers = globSync(`${ENGINE}gpu/shaders/*.ts`).map((path) => path.slice(ENGINE.length)).filter((path) => codeOf(path).includes('blade.look.w'));
  assert.deepEqual(readers, ['gpu/shaders/grass.wgsl.ts']);
});

test('only what grows is made of leaf', () => {
  const leafy = globSync(`${ENGINE}world/**/*.ts`).map((path) => path.slice(ENGINE.length)).filter((path) => /matter: (?:[^,}]*\? )?'(?:broad)?leaf'/.test(codeOf(path)));
  assert.deepEqual(leafy, ['world/snow-flora.ts']);
});
