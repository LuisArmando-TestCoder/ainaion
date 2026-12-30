import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landGrowthWgsl, weaveAt, woven } from '../src/engine/techniques/land-growth.wgsl.ts';
import { grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { BLADES, layoutOf } from '../src/engine/world/grass-field.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';
import { VOLUNA_GRASSLANDS, VOLUNA_GROWTH, VOLUNA_MEADOW } from '../src/engine/world/planets/voluna.ts';

const SEED = 7;
const SPOTS = Array.from({ length: 20000 }, (_, k) => weaveAt([k * 3.77, k * 1.13 + 5, k * 0.521 - 3], VOLUNA_GROWTH, SEED));
const SHARES = [0.1, 0.25, 0.5, 0.75, 0.9];
const brightness = ([red, green, blue]: readonly [number, number, number]): number => 0.2126 * red + 0.7152 * green + 0.0722 * blue;

test('a border woven from clumps leaves whole colours whole', () => {
  for (const weave of [0, 0.3, 0.5, 1]) {
    assert.equal(woven(0, weave, 1), 0);
    assert.equal(woven(1, weave, 1), 1);
  }
});

test('weaving two colours keeps how much there is of each, so far land does not change as its clumps settle', () => {
  for (const share of SHARES) {
    const mean = SPOTS.reduce((sum, weave) => sum + woven(share, weave, 1), 0) / SPOTS.length;
    assert.ok(Math.abs(mean - share) < 0.04, `${share} became ${mean}`);
  }
});

test('the broad shades of a grown land stay close, so no cloud of light lies on it like a brush stroke', () => {
  const { deep, light } = VOLUNA_MEADOW.shades.afar;
  assert.ok(brightness(light) / brightness(deep) < 1.3);
});

test('grass passes into other grass of nearly its own brightness, so no patch reads as a dark hollow', () => {
  const { everywhere, patches } = VOLUNA_GRASSLANDS;
  for (const { afar: { shade, sunny } } of Object.values(patches)) {
    for (const [other, own] of [[shade, everywhere.afar.shade], [sunny, everywhere.afar.sunny]] as const) {
      assert.ok(Math.abs(Math.log(brightness(other) / brightness(own))) < Math.log(1.2));
    }
  }
});

test('the swells of the land are never folded at zero, which would crease it like a brain', () => {
  assert.doesNotMatch(landGrowthWgsl(VOLUNA_GROWTH), /abs\(|found\.x \*|vec2f\(found/);
  const steepest = Math.max(...VOLUNA_GROWTH.bands.map(({ stands, metres }) => stands / metres));
  assert.ok(steepest < 0.05 && VOLUNA_GROWTH.nap < 0.15);
});

test('the bands of a grown land come finer and finer, each a step the eye can follow', () => {
  const widths = VOLUNA_GROWTH.bands.map(({ metres }) => metres);
  for (const [coarse, fine] of [[widths[0], widths[1]], [widths[1], widths[2]]] as const) {
    assert.ok(coarse / fine > 2 && coarse / fine < 4);
  }
});

test('the grass close by keeps the deep and light waves that make it silky, whatever calms the far hills', () => {
  const { deep, light } = VOLUNA_MEADOW.shades;
  assert.ok(brightness(light) / brightness(deep) > 2);
  const near = grassScatterWgsl({ recipe: VOLUNA_OF_THE_WORLD, seed: SEED }, layoutOf(BLADES, VOLUNA_OF_THE_WORLD.shape.radius));
  assert.match(near, /growthOn\(root, vec3f\(1\.0\), smoothstep\([^;]+frame\.camera\.xyz\)\)\)/);
  assert.ok(VOLUNA_MEADOW.smooths.lens[0] >= BLADES.cameraFadeEnd);
});
