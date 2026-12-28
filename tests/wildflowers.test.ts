/** @central The little flowers of the meadow stay few, keep their place at every distance and never cost more than their stage may, even where they grow thickest. They glow only for a ray that falls into shade. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOWER_FIELDS } from '../src/engine/gpu/wildflower-pass.ts';
import { roomForFlowers, wildflowerDrawWgsl, wildflowerScatterWgsl } from '../src/engine/gpu/shaders/wildflower.wgsl.ts';
import { WILDFLOWER_MESHES } from '../src/engine/mesh/wildflower-mesh.ts';
import { type GrassLayer, layoutOf } from '../src/engine/world/grass-field.ts';
import { WORLD_SEED } from '../src/engine/world/index.ts';
import { toneOf, linearOf } from '../src/engine/world/colour.ts';
import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import { FEWEST_PETALS, FLOWER_DOTS, FLOWER_FORMS, FLOWERS_NEAR, MOST_PETALS, PETAL_TEXTURES, REVEALED, revealedShare, WILDFLOWER_FIELD, WILDFLOWER_STAGES, WILDFLOWERS } from '../src/engine/world/wildflowers.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const PLANS = [firstPlan(WORLD_SEED), { recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED }];
const { bloom, simple, blot, dot } = WILDFLOWER_STAGES;
const { densest, sparsest } = WILDFLOWER_FIELD;

function mostStanding(layer: GrassLayer, from: number, to: number): number {
  const metres = Array.from({ length: Math.ceil(to - from) }, (_, index) => from + index + 0.5);
  return metres.reduce((sum, away) => sum + 2 * Math.PI * away * Math.min(revealedShare(away) * REVEALED.fadesOver, 1) * densest, 0) / layer.spacing ** 2;
}

test('the flowers of every stage fit their budget even where they grow thickest all around', () => {
  const costs = {
    bloom: mostStanding(FLOWERS_NEAR, 0, bloom.within) * WILDFLOWER_MESHES.bloom.indices.length,
    simple: mostStanding(FLOWERS_NEAR, bloom.within, simple.within) * WILDFLOWER_MESHES.simple.indices.length,
    blot: mostStanding(FLOWERS_NEAR, simple.within, blot.within) * WILDFLOWER_MESHES.blot.indices.length,
    dot: mostStanding(FLOWER_DOTS, blot.within, dot.within) * WILDFLOWER_MESHES.blot.indices.length,
  };
  for (const name of ['bloom', 'simple', 'blot', 'dot'] as const) assert.ok(costs[name] <= WILDFLOWER_STAGES[name].mostCorners, `${name}: ${Math.round(costs[name])} corners`);
});

test('each stage is drawn more simply than the one before it', () => {
  const corners = [WILDFLOWER_MESHES.bloom, WILDFLOWER_MESHES.simple, WILDFLOWER_MESHES.blot].map(({ indices }) => indices.length);
  assert.ok(corners[1]! * 4 < corners[0]! && corners[2]! * 4 < corners[1]!, corners.join(' > '));
  assert.ok(bloom.within < simple.within && simple.within < blot.within && blot.within < dot.within);
});

test('a flower keeps its place when it turns into a dot, and one stage has grown before the other is gone', () => {
  for (const same of ['spacing', 'salt'] as const) assert.equal(FLOWERS_NEAR[same], FLOWER_DOTS[same]);
  assert.ok(FLOWER_DOTS.growsFrom <= FLOWERS_NEAR.fadeStart && FLOWER_DOTS.grownBy <= FLOWERS_NEAR.fadeEnd);
});

test('the farther a field is, the fewer flowers show in the same piece of picture', () => {
  const EYE_METRES = [1.6, 4, 9];
  for (const high of EYE_METRES) {
    const inPicture = Array.from({ length: 60 }, (_, index) => REVEALED.within + index * 2).map((away) => (revealedShare(away) * away ** 3) / high);
    for (const [index, share] of inPicture.entries()) assert.ok(index === 0 || share <= inPicture[index - 1]! * 1.0001, `${high} m high, step ${index}: ${share}`);
  }
  assert.equal(revealedShare(0), 1);
  assert.equal(revealedShare(REVEALED.within), 1);
});

test('flowers stay sparse: the thickest field holds less than one to two square metres, and a thin one less than half of that', () => {
  assert.ok(densest / FLOWERS_NEAR.spacing ** 2 <= 0.5 && sparsest <= densest / 2);
});

test('there is room in the buffer for the thickest field', () => {
  for (const { layer } of FLOWER_FIELDS) {
    const layout = layoutOf(layer, VOLUNA_OF_THE_WORLD.shape.radius);
    assert.ok(roomForFlowers(layout) >= mostStanding(layer, layout.innerMetres, layout.reachMetres), layer.name);
  }
});

test('every kind can be built from the meshes, and is small', () => {
  for (const { name, form, petals, layers, long, stem } of WILDFLOWERS) {
    assert.ok(petals * layers <= MOST_PETALS, name);
    assert.ok(form !== 'open' || petals <= FEWEST_PETALS || layers <= 2, name);
    assert.ok(long < 0.05 && stem[0] < stem[1] && stem[1] < 0.8, name);
  }
  assert.equal(new Set(WILDFLOWERS.map(({ name }) => name)).size, WILDFLOWERS.length);
});

test('the field holds every form, every petal texture, white and hues from all around the wheel', () => {
  for (const form of FLOWER_FORMS) assert.ok(WILDFLOWERS.some((kind) => kind.form === form), form);
  for (const texture of PETAL_TEXTURES) assert.ok(WILDFLOWERS.some((kind) => kind.texture === texture), texture);
  const tones = WILDFLOWERS.map(({ petal }) => toneOf(linearOf(petal)));
  assert.ok(tones.some(({ chroma }) => chroma < 0.03));
  const quarters = new Set(tones.filter(({ chroma }) => chroma > 0.05).map(({ hue }) => Math.floor((((hue % 360) + 360) % 360) / 60)));
  assert.ok(quarters.size >= 4, `${quarters.size} sixths of the wheel`);
});

test('on every planet a flower glows by the ray that touches it and by nothing else', () => {
  for (const plan of PLANS) for (const { layer, shapes } of FLOWER_FIELDS) {
    const layout = layoutOf(layer, plan.recipe.shape.radius);
    const draw = wildflowerDrawWgsl(plan, layout);
    assert.match(draw, /let glow = [^;]*\* in\.light\.y \*/);
    assert.match(draw, /return here \* sunUp \* max\(amongTrees, amongClouds\);/);
    assert.match(wildflowerScatterWgsl(plan, layout, shapes.meshes.length), /bladesOn\(untrodden\(/);
  }
});
