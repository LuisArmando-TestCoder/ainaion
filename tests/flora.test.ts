import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import { flowerDrawWgsl, flowerScatterWgsl } from '../src/engine/gpu/shaders/flower.wgsl.ts';
import { brightnessOf } from '../src/engine/world/colour.ts';
import { COMPANIONS, FLOWER_DENSITY, FLOWER_KINDS, FLOWERS, kindsOf, litColour, MAX_LAYERS, MAX_PETALS, paintsOf, shadeHue, SPRAY } from '../src/engine/world/flora.ts';
import { FLORA_BIOMES, paintOf } from '../src/engine/world/palettes.ts';

test('every flower is painted only from the palette that rules its biome', () => {
  for (const kind of FLOWER_KINDS) for (const paint of paintsOf(kind)) assert.doesNotThrow(() => paintOf(kind.biome, paint), `${kind.name} uses ${paint}`);
});

test('every biome grows at least two kinds of flower, and names are not repeated', () => {
  FLORA_BIOMES.forEach((biome) => assert.ok(kindsOf(biome).length >= 2, `${biome} has ${kindsOf(biome).length}`));
  assert.equal(new Set(FLOWER_KINDS.map((kind) => kind.name)).size, FLOWER_KINDS.length);
});

test('nothing living flowers in the snow: every snow flower is frozen, and no other is', () => {
  FLOWER_KINDS.forEach((kind) => assert.equal(kind.frozen, kind.biome === 'snow', kind.name));
});

test('flowers are rarer on sand, snow and rock than in the meadow', () => {
  (['sand', 'snow', 'rock'] as const).forEach((biome) => assert.ok(FLOWER_DENSITY[biome] < FLOWER_DENSITY.meadow / 2, biome));
});

test('every flower fits the petals the draw pass can build and stands on a stem shorter than a person', () => {
  for (const kind of FLOWER_KINDS) {
    assert.ok(kind.petals >= 3 && kind.petals <= MAX_PETALS, kind.name);
    assert.ok(kind.stem[0] > 0 && kind.stem[0] <= kind.stem[1] && kind.stem[1] < 1, kind.name);
    assert.ok(kind.layers >= 1 && kind.layers <= MAX_LAYERS, kind.name);
    assert.ok(kind.pointed > 0 && kind.pointed < 1, kind.name);
  }
});

test('a shadow hue keeps the brightness of its lit colour, so only the world\'s own light darkens it', () => {
  for (const kind of FLOWER_KINDS) {
    const [lit, shade] = [litColour(kind.biome, kind.petal), shadeHue(kind.biome, kind.petal)];
    shade.forEach((channel) => assert.ok(channel >= 0 && channel <= 1));
    assert.ok(brightnessOf(shade) <= brightnessOf(lit) * 1.001, kind.name);
    assert.ok(brightnessOf(shade) > brightnessOf(lit) * 0.5, `${kind.name}: the shade is darkened twice`);
  }
});

test('the flower shaders carry every kind and stay within the instance buffer', () => {
  const layout = layoutOf(FLOWERS, PLANET.radius);
  const [scatter, draw] = [flowerScatterWgsl(firstPlan(1), layout), flowerDrawWgsl(firstPlan(1), layout)];
  assert.ok(scatter.includes(`const KIND_COUNT = ${FLOWER_KINDS.length};`));
  assert.equal(draw.split('Kind(vec4f(').length - 1, FLOWER_KINDS.length);
  assert.ok(layout.maxBlades < 40000, `${layout.maxBlades} flower cells`);
});

const bloomOf = (biome: (typeof FLORA_BIOMES)[number]): number => Math.max(...kindsOf(biome).map((kind) => kind.petalLength));
const DESOLATE = ['sand', 'snow', 'rock'] as const;

test('desolate places grow chaotic shapes while the meadow stays orderly', () => {
  DESOLATE.forEach((biome) => kindsOf(biome).forEach((kind) => assert.ok(kind.wild >= 0.6, `${kind.name} is too tidy`)));
  kindsOf('meadow').forEach((kind) => assert.ok(kind.wild <= 0.2, `${kind.name} is too wild`));
});

test('sand grows the biggest blooms and few of them; snow grows the smallest and the fewest', () => {
  FLORA_BIOMES.filter((biome) => biome !== 'sand').forEach((biome) => assert.ok(bloomOf('sand') > bloomOf(biome), `${biome} blooms as big as sand`));
  kindsOf('snow').forEach((kind) => assert.ok(kind.petalLength <= Math.min(...kindsOf('meadow').map((meadow) => meadow.petalLength)), `${kind.name} is not little`));
  assert.ok(FLOWER_DENSITY.sand < FLOWER_DENSITY.meadow / 10);
  FLORA_BIOMES.filter((biome) => biome !== 'snow').forEach((biome) => assert.ok(FLOWER_DENSITY.snow < FLOWER_DENSITY[biome], `${biome} is sparser than snow`));
});

test('two kinds keep every meadow drift company: blue stars and white sprays', () => {
  const companions = COMPANIONS.map((name) => kindsOf('meadow').find((kind) => kind.name === name));
  assert.ok(companions.every((kind) => kind !== undefined));
  assert.equal(companions.filter((kind) => kind?.spray).length, 1);
});

test('a spray has blossoms left for its far shape and branches left for its near one', () => {
  assert.ok(SPRAY.blossoms > MAX_PETALS && SPRAY.blossoms < MAX_PETALS * MAX_LAYERS);
});
