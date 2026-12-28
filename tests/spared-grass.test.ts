/** @central The lowest detail of the picture has to be worth asking for. These tests reckon how many points the near grass costs at full detail and at the lowest, from the same tables the shaders are written from, and hold that the light of a blade is reckoned once for a blade and never for each of its pixels. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bladeVertices, grassDrawWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { layoutOf, thickness, type GrassLayer } from '../src/engine/world/grass-field.ts';
import { FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { TURF } from '../src/engine/world/meadow-paint.ts';
import { ALL_GRASS } from '../src/engine/world/sand-grass.ts';
import { smoothstep } from '../src/engine/math/smoothstep.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const MOST_AT_LOWEST = { meadow: 0.45, dune: 0.6 } as const;
const RING = 0.05;

const pointsOf = (layer: GrassLayer, detail: number): number => {
  const drawnIn = TURF.leastReach + (1 - TURF.leastReach) * detail;
  const share = layer.staysWhole ? 1 : layer.isSpared ? detail : Math.max(TURF.leastShare, detail);
  const reach = layer.fadeEnd * (layer.staysWhole ? 1 : drawnIn);
  const rings = Array.from({ length: Math.ceil(reach / RING) }, (_, index) => (index + 0.5) * RING);
  const standing = rings.reduce((sum, away) => sum + 2 * Math.PI * away * RING * thickness(layer, away) * (layer.grownBy > 0 ? smoothstep(layer.growsFrom, layer.grownBy, away / drawnIn) : 1), 0);
  return (standing * share * bladeVertices(layer)) / layer.spacing ** 2;
};

for (const dress of ['meadow', 'dune'] as const) {
  test(`the lowest detail draws the ${dress} grass with at most ${MOST_AT_LOWEST[dress] * 100}% of its points`, () => {
    const layers = ALL_GRASS.filter((layer) => (layer.dress ?? 'meadow') === dress);
    const [full, lowest] = [1, 0].map((detail) => layers.reduce((sum, layer) => sum + pointsOf(layer, detail), 0));
    assert.ok(lowest! < full! * MOST_AT_LOWEST[dress], `${((100 * lowest!) / full!).toFixed(0)}%`);
  });
}

test('the light on a blade is looked up for the blade and not for each pixel', () => {
  for (const recipe of [FIRST_PLANET, VOLUNA_OF_THE_WORLD]) {
    for (const layer of ALL_GRASS) {
      const shader = grassDrawWgsl({ recipe, seed: WORLD_SEED }, layoutOf(layer, recipe.shape.radius));
      assert.doesNotMatch(shader.slice(shader.indexOf('fn bladeFragment(')), /sunLightAt\(|skyAmbient\(|skyUnderCrowns\(/, layer.name);
    }
  }
});
