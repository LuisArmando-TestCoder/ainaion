/** @central No biome of any planet goes without little flowers. They grow by the same rule as the silky grass, so where every-biome-grassed.test.ts finds grass there are flowers too; these tests hold that each ground has a bouquet of its own that stands out from its grass, that the sowing draws from all of them, that the lawns of the rift and of its caves bear theirs, and that this stays cheap. A new ground without a bouquet fails here. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caveFlowersWgsl, riftFlowersWgsl } from '../src/engine/gpu/shaders/root-flower.wgsl.ts';
import { wildflowerScatterWgsl } from '../src/engine/gpu/shaders/wildflower.wgsl.ts';
import { FLOWER_FIELDS } from '../src/engine/gpu/wildflower-pass.ts';
import { distanceBetween } from '../src/engine/math/index.ts';
import { WILDFLOWER_MESHES } from '../src/engine/mesh/wildflower-mesh.ts';
import { flowerRank, laySods, type Sod, SODS } from '../src/engine/mesh/strewn/sods.ts';
import { BOUQUETS, bouquetSpans, FLOWER_GROUNDS, SURFACE_KINDS } from '../src/engine/world/bouquets.ts';
import { linearOf, toneOf } from '../src/engine/world/colour.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { hash3 } from '../src/engine/world/noise.ts';
import { ROOT_FLOWERS } from '../src/engine/world/root-flowers.ts';
import { WILD_GROUNDS, WILD_TURF } from '../src/engine/world/wild-turf.ts';
import { FEWEST_PETALS, FLOWERS_NEAR, MOST_PETALS, WILDFLOWER_FIELD, WILDFLOWER_STAGES } from '../src/engine/world/wildflowers.ts';
import { unrolledLength } from './support/unrolled-length.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const LEAST_KINDS = 5;
const LEAST_HUES = 3;
const APART = 0.12;
const LONGEST = 200e3;

test('every ground has a bouquet of several kinds, forms and hues', () => {
  assert.deepEqual(FLOWER_GROUNDS, ['meadow', ...WILD_GROUNDS]);
  for (const [ground, kinds] of Object.entries(BOUQUETS)) {
    assert.ok(kinds.length >= LEAST_KINDS, ground);
    assert.equal(new Set(kinds.map(({ form }) => form)).size, 3, ground);
    const hues = new Set(kinds.map(({ petal }) => toneOf(linearOf(petal))).filter(({ chroma }) => chroma > 0.05).map(({ hue }) => Math.floor((((hue % 360) + 360) % 360) / 60)));
    assert.ok(hues.size >= LEAST_HUES, `${ground}: ${hues.size}`);
  }
});

test('every kind has a name of its own, can be built from the meshes, and is small', () => {
  const kinds = Object.values(BOUQUETS).flat();
  assert.equal(new Set(kinds.map(({ name }) => name)).size, kinds.length);
  for (const { name, form, petals, layers, long, stem } of kinds) {
    assert.ok(petals * layers <= MOST_PETALS, name);
    assert.ok(form !== 'open' || petals <= FEWEST_PETALS || layers <= 2, name);
    assert.ok(long < 0.05 && stem[0] < stem[1] && stem[1] < 0.8, name);
  }
});

test('the flowers of a ground stand out from its grass', () => {
  for (const ground of WILD_GROUNDS) for (const { name, petal } of BOUQUETS[ground]) assert.ok(distanceBetween(linearOf(petal), WILD_TURF[ground].sunny) > APART, name);
});

test('the sowing knows where each ground has its kinds', () => {
  bouquetSpans().forEach(({ first, kinds }, index) => assert.deepEqual(SURFACE_KINDS.slice(first, first + kinds), BOUQUETS[FLOWER_GROUNDS[index]!]));
});

for (const recipe of [FIRST_PLANET, VOLUNA_OF_THE_WORLD]) {
  test(`flowers of ${recipe.name} grow wherever its silky grass grows, by a program short enough for every card`, () => {
    for (const { layer, shapes } of FLOWER_FIELDS) {
      const shader = wildflowerScatterWgsl({ recipe, seed: WORLD_SEED }, layoutOf(layer, recipe.shape.radius), shapes.meshes.length);
      assert.match(shader, /let turf = biome\.meadow \+ wildShare\(wild\);\n {2}let grows = smoothstep\([^;]*, turf\)/);
      assert.match(shader, /bouquetOf\(biome\.meadow, wild, /);
      const length = unrolledLength(shader, 'scatter');
      assert.ok(length > 20e3 && length < LONGEST, `${length} letters`);
    }
  });
}

const [RIFT_FLOWERS_WGSL, CAVE_FLOWERS_WGSL] = [riftFlowersWgsl(WORLD_SEED), caveFlowersWgsl(WORLD_SEED)];

test('the lawns of the rift and of its caves bear flowers, and only a ray makes them glow', () => {
  for (const shader of [RIFT_FLOWERS_WGSL, CAVE_FLOWERS_WGSL]) {
    assert.match(shader, /fn flowerVertex\(/);
    assert.match(shader, /\* in\.light\.x \* /);
  }
  assert.match(RIFT_FLOWERS_WGSL, /let touched = sunAmongShade\(top\);/);
  assert.match(CAVE_FLOWERS_WGSL, /let touched = 0\.0;/);
  assert.doesNotMatch(CAVE_FLOWERS_WGSL.slice(CAVE_FLOWERS_WGSL.indexOf('fn flowerVertex(')), /(grainAt|sunAt|treeShade\w*)\(/, 'the caves bind neither grain nor crowns');
});

test('a lawn of the rift bears about as many flowers as a meadow, and they cost little', () => {
  const perSquare = ROOT_FLOWERS.share / SODS.metres ** 2;
  const { sparsest, densest } = WILDFLOWER_FIELD;
  assert.ok(perSquare >= sparsest / FLOWERS_NEAR.spacing ** 2 && perSquare <= densest / FLOWERS_NEAR.spacing ** 2, `${perSquare}`);
  const [, gone] = ROOT_FLOWERS.fades;
  const over = (metres: number): number => Math.PI * (metres + SODS.plot * SODS.metres) ** 2 * perSquare;
  const { bloom, simple } = WILDFLOWER_STAGES;
  const corners = over(bloom.within) * WILDFLOWER_MESHES.bloom.indices.length + over(simple.within) * WILDFLOWER_MESHES.simple.indices.length + over(gone) * WILDFLOWER_MESHES.blot.indices.length;
  assert.ok(corners < 0.5e6, `${corners}`);
});

test('the flowers of a plot are its first sods', () => {
  const sods = Array.from({ length: 4000 }, (_, index): Sod => ({ at: [(index % 50) * SODS.metres, 0, Math.floor(index / 50) * SODS.metres], normal: [0, 1, 0], seed: hash3(index, 1, 2, 3), tall: 1, grows: 1, light: 1 }));
  const { rows, plots } = laySods(sods, ROOT_FLOWERS.share);
  const seeds = new Uint32Array(rows);
  const rankOf = (sod: number): number => flowerRank(seeds[(sod * SODS.bytes) / 4 + 7]!);
  for (const { first, count, flowers } of plots) for (let sod = 0; sod < count; sod++) assert.equal(rankOf(first + sod) < ROOT_FLOWERS.share, sod < flowers);
  assert.equal(plots.reduce((sum, { flowers }) => sum + flowers, 0), sods.filter(({ seed }) => flowerRank(seed) < ROOT_FLOWERS.share).length);
});
