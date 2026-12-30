/** @central A single blade of grass holds up in front of the lens. These tests hold that its bands come finer step by step, that a near blade bends in more pieces and gives them back before the plain one takes over, and that no near blade is left out of its list. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLADE_SEGMENTS, bladeVertices, grassDrawWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { DEW, DEW_WGSL } from '../src/engine/techniques/dew.wgsl.ts';
import { cauchyOf, FRAUNHOFER, indexAt } from '../src/engine/world/crystal/crystal-matter.ts';
import { BLADE_GRAMMAR } from '../src/engine/techniques/material-grammar.wgsl.ts';
import { BLADES, curvedMost, GRASS, GRASS_LAYERS, layoutOf, STRANDS } from '../src/engine/world/grass-field.ts';
import { FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { TEMPLE_GRASS } from '../src/engine/world/temple-flowers.ts';
import { OPEN_LAND, sodsIn, TEMPLE_FLOORS } from '../src/engine/gpu/shaders/grass-soils.wgsl.ts';
import { CAVE_WEATHER, RIFT_WEATHER } from '../src/engine/gpu/shaders/lawn-light.wgsl.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const { radius } = VOLUNA_OF_THE_WORLD.shape;
const STEEPEST_STEP = 5;

test('the bands of a blade come finer step by step, with no gap a lens could fall into', () => {
  const sizes = BLADE_GRAMMAR.bands.map(({ metres }) => metres);
  sizes.slice(1).forEach((finer, i) => {
    assert.ok(finer < sizes[i]!, `band ${i + 1} is finer than the one before`);
    assert.ok(sizes[i]! / finer <= STEEPEST_STEP, `band ${i + 1} follows closely`);
  });
});

test('a near blade bends in more pieces than a far one, and all near ones have room', () => {
  for (const layer of [BLADES, STRANDS]) {
    const { splits, from, to } = layer.curves!;
    assert.ok(bladeVertices(layer, splits) > bladeVertices(layer) * 3, layer.name);
    assert.ok(from < to, layer.name);
    const standing = (GRASS.beds * Math.PI * to ** 2) / layer.spacing ** 2;
    assert.ok(curvedMost(layoutOf(layer, radius)) >= standing, layer.name);
  }
});

test('the slope of a blade is read before any pixel of it is dropped', () => {
  const source = grassDrawWgsl({ recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED }, layoutOf(BLADES, radius));
  const fragment = source.slice(source.indexOf('fn bladeFragment('));
  assert.ok(fragment.indexOf('leafOf(in)') > 0);
  assert.ok(fragment.indexOf('leafOf(in)') < fragment.indexOf('discard'));
});

test('the dew comes finer step by step, and every bead fits in its own cell', () => {
  DEW.sizes.forEach(({ name, metres, fills: [least, most] }, i) => {
    assert.ok(least < most && most <= 0.5, name);
    if (i > 0) assert.ok(metres < DEW.sizes[i - 1]!.metres, name);
  });
});

test('only a near blade carries the drop that hangs from its point', () => {
  const joints = (splits: number): number => (BLADES.segments ?? BLADE_SEGMENTS) * splits * 2 + 1;
  assert.equal(bladeVertices(BLADES), joints(1));
  assert.ok(bladeVertices(BLADES, 5) > joints(5));
});

test('every single blade of the universe holds up close, on every planet and every soil', () => {
  const soils = [OPEN_LAND, TEMPLE_FLOORS, sodsIn(RIFT_WEATHER), sodsIn(CAVE_WEATHER), sodsIn(OPEN_LAND.weather)];
  for (const layer of [...GRASS_LAYERS, ...TEMPLE_GRASS].filter(({ tufts }) => tufts === 1)) {
    assert.ok(layer.curves, layer.name);
    for (const recipe of [FIRST_PLANET, VOLUNA_OF_THE_WORLD]) {
      for (const soil of soils) {
        const source = grassDrawWgsl({ recipe, seed: WORLD_SEED }, layoutOf(layer, recipe.shape.radius), soil);
        assert.match(source, /leaf\.dew\.covers\)/, layer.name);
      }
    }
  }
});

test('the drawing of blades names no length for its list, for the near list is shorter than the far one', () => {
  for (const layer of [...GRASS_LAYERS, ...TEMPLE_GRASS]) {
    for (const recipe of [FIRST_PLANET, VOLUNA_OF_THE_WORLD]) {
      assert.match(grassDrawWgsl({ recipe, seed: WORLD_SEED }, layoutOf(layer, recipe.shape.radius)), /var<storage, read> blades: array<Blade>;/, layer.name);
    }
  }
});

test('dew bends light by the laws of the crystals, a little more for blue than for red', () => {
  const { rests, spreads } = cauchyOf({ bends: DEW.water });
  assert.ok(spreads > 0);
  assert.ok(Math.abs(indexAt({ rests, spreads }, FRAUNHOFER.yellow) - 1.333) < 0.001);
  const source = grassDrawWgsl({ recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED }, layoutOf(BLADES, radius));
  assert.equal(source.split('fn thrownBack(').length, 2);
  assert.match(source, /refract\(sight, normalize\(at\), 1\.0 \/ index\)/);
});

test('noise shifts the dew by more than the cells of the finest beads, and is not asked where no bead can show', () => {
  assert.ok(DEW.strays.by > DEW.sizes.at(-1)!.metres);
  const asks = DEW_WGSL.indexOf('if (stillSeen(');
  assert.ok(asks > 0 && asks < DEW_WGSL.indexOf('gradientNoise3('));
});
