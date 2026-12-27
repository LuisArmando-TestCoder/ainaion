import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scale, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, createWoods, FIRST_PLANET, layerAt, layeredShare, problemsOfLayers, STORYBOOK_BIOMES, STORYBOOK_LAYERS, type VegetationLayer, WORLD_SEED } from '../src/engine/world/index.ts';
import { apartIn } from '../src/engine/world/placement-rules.ts';
import { apartBy } from '../src/engine/world/plant-spacing.ts';
import { groundsUnder } from '../src/engine/world/woodland/grounds.ts';
import { countryAt, HABITAT } from '../src/engine/world/woodland/habitats.ts';

const { radius } = FIRST_PLANET.shape;
const spots = Array.from({ length: 4000 }, (_, index): Vec3 => {
  const height = 1 - (2 * (index + 0.5)) / 4000;
  const flat = Math.sqrt(1 - height * height);
  return [flat * Math.cos(index * 2.399963), height, flat * Math.sin(index * 2.399963)];
});
const layers: readonly VegetationLayer[] = Object.values(STORYBOOK_LAYERS);
const layered = createWoods(buildPlanet(WORLD_SEED, { ...FIRST_PLANET, biomes: STORYBOOK_BIOMES, layers: STORYBOOK_LAYERS }), { isClear: () => true, pathMetres: () => 4 });

test('every layer is a whole pair of plants that some wood sows', () => {
  const sown = new Set(Object.values(HABITAT).flatMap((habitat) => Object.keys(habitat.sown)));
  assert.deepEqual(problemsOfLayers(STORYBOOK_LAYERS, sown), []);
  assert.equal(problemsOfLayers({ torn: { ...STORYBOOK_LAYERS.floor, over: ['fern', 'moonflower'], under: ['fern'] } }, sown).length, 2);
});

test('the cut parts a pair: never both at one place, each thicker the further from the cut, and both with land of their own', () => {
  for (const layer of layers) {
    const [over, under] = [layer.over[0]!, layer.under[0]!];
    const told = spots.map((up) => ({ risen: layerAt(layer, up, radius, WORLD_SEED), over: layeredShare({ layer }, over, up, radius, WORLD_SEED), under: layeredShare({ layer }, under, up, radius, WORLD_SEED) })).sort((one, other) => one.risen - other.risen);
    told.forEach((at, index) => {
      assert.equal(at.over * at.under, 0);
      if (index > 0) assert.ok(at.over >= told[index - 1]!.over && at.under <= told[index - 1]!.under);
    });
    for (const side of ['over', 'under'] as const) assert.ok(told.filter((at) => at[side] > 0.5).length > spots.length / 20, `${side[0]} of ${layer.metres} m`);
  }
});

test('a plant that no layer names grows as it did', () => {
  assert.equal(layeredShare(STORYBOOK_LAYERS, 'stone', spots[0]!, radius, WORLD_SEED), 1);
});

test('the woods keep to their layers, and still nothing collides', () => {
  for (const up of [spots[700]!, spots[1900]!, spots[3100]!]) {
    const plants = layered.plotsNear(up, 60).flatMap((plot) => layered.plotAt(plot, 'standing').plants);
    for (const one of plants) assert.ok(layeredShare(STORYBOOK_LAYERS, one.kind, one.up, radius, WORLD_SEED) > 0 || layers.some((layer) => Math.abs(layerAt(layer, one.up, radius, WORLD_SEED)) < 0.02), one.kind);
    plants.forEach((one, index) => plants.slice(index + 1).filter(({ wood }) => wood === one.wood).forEach((other) => {
      assert.ok(apartBy(scale(one.up, radius), scale(other.up, radius)) >= apartIn(STORYBOOK_BIOMES[one.wood])(one, other) - 1e-6, `${one.kind} and ${other.kind}`);
    }));
  }
});

test('the ground of a wood lies under that wood and nowhere else', () => {
  const [valley, forest] = groundsUnder(radius).map(({ where }) => where.measure);
  for (const up of spots) {
    const { toForest, toValley } = countryAt(up, radius, WORLD_SEED);
    for (const [share, metres] of [[forest!(up, WORLD_SEED), toForest], [valley!(up, WORLD_SEED), toValley]] as const) assert.ok(metres > 0 === share > 0.5 || Math.abs(metres) < 1e-6, `${share} at ${metres} m`);
  }
});
