/** @central The best grass lies round the being and under the lens at once. These tests hold that both beds are whole wherever the lens hangs, that ground they share is sown once, and that a lens high in the air sows nothing under it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bedPatches, bedSower } from '../src/engine/gpu/sower.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { BLADES, cellOf, GRASS_LAYERS, type GrassLayout, inBeds, layoutOf, ownsBlade, projectOntoFace } from '../src/engine/world/grass-field.ts';
import { normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { WORLD_SEED } from '../src/engine/world/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const { radius } = VOLUNA_OF_THE_WORLD.shape;
const PLAN = { recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED };
const at = (east: number, north: number, high = 0): Vec3 => scale(normalize([radius, east, north]), radius + high);
const BEING = at(300, 200);

const isSown = (layout: GrassLayout, lens: Vec3, place: Vec3): boolean =>
  bedPatches(BEING, lens, layout).some(({ face, cellX, cellY }) => {
    const spot = normalize(place);
    if (!ownsBlade(face, spot)) return false;
    const point = projectOntoFace(face, spot)!;
    const [x, y] = [cellOf(point.s, layout) - cellX, cellOf(point.t, layout) - cellY];
    return x >= 0 && x < layout.patchSide && y >= 0 && y < layout.patchSide;
  });

test('wherever the lens hangs near the land, each layer is whole round the being and under the lens', () => {
  for (const layer of GRASS_LAYERS) {
    const layout = layoutOf(layer, radius);
    for (const away of [0, 3, 12, 40, 150]) {
      const lens = at(300 + away, 200, 2);
      for (let turn = 0; turn < 12; turn++) {
        const [east, north] = [Math.cos(turn), Math.sin(turn)].map((part) => part * layer.fadeEnd) as [number, number];
        assert.ok(isSown(layout, lens, at(300 + east, 200 + north)), `${layer.name} round the being`);
        assert.ok(isSown(layout, lens, at(300 + away + east, 200 + north)), `${layer.name} under a lens ${away} m off`);
      }
    }
  }
});

test('a lens on the being sows no more ground than the being alone, and one high above sows none of its own', () => {
  const layout = layoutOf(BLADES, radius);
  const alone = layout.patchSide ** 2;
  const threads = (lens: Vec3): number => bedSower(layout).round(BEING, lens).threads;
  assert.equal(threads(BEING), alone);
  assert.equal(threads(at(340, 200, 2)), 2 * alone);
  assert.equal(threads(at(340, 200, 300)), alone);
});

test('ground that both beds share is sown once, and there is room for two whole beds', () => {
  for (const layer of GRASS_LAYERS) {
    const layout = layoutOf(layer, radius);
    assert.equal(inBeds(layout).maxBlades, 2 * layout.maxBlades);
    assert.match(grassScatterWgsl(PLAN, layout), /isSownBefore\(site\.at, id\.x\)/);
    assert.match(grassDrawWgsl(PLAN, layout), /fromBeds\(root, frame\.centre\.xyz, frame\.camera\.xyz\)/);
  }
});
