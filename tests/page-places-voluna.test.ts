/** @central Every page whose story belongs to a landmark of Voluna finds dry, free and level ground there, in the very land a visitor walks and among the trees that stand in it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAGE_PLACES } from '../src/app/page-places.ts';
import { isFreeSpot, isLandmark, landmarksPatiently } from '../src/app/voluna-outlooks.ts';
import { distanceBetween, hurried, length, scale, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, createWoods, type Footing, PAGE_LAYING, pageSpot, seaRadiusOf, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const voluna = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const landmarks = hurried(landmarksPatiently(voluna));
const woods = createWoods(voluna, { isClear: () => true, pathMetres: () => 4 });
const footing: Footing = { under: (up) => ({ radius: surfaceRadius(voluna, up) }), waterRadius: seaRadiusOf(voluna) };
const steps = Math.max(...PAGE_LAYING.rings) + PAGE_LAYING.level;

test('every page at a landmark of Voluna has dry and free ground to lie over', () => {
  const pages = Object.entries(PAGE_PLACES).flatMap(([chapter, way]) => (isLandmark(way) ? [{ chapter, way }] : []));
  assert.ok(pages.length > 5);
  for (const { chapter, way } of pages) {
    const [landmark] = landmarks[way];
    assert.ok(landmark, `the page ${chapter} belongs to ${way}, which Voluna does not have`);
    const at: Vec3 = scale(landmark.up, surfaceRadius(voluna, landmark.up));
    hurried(woods.growNear(landmark.up, PAGE_LAYING.planted));
    const spot = pageSpot({ at, toward: landmark.toward }, footing, { isFree: (up) => isFreeSpot(voluna, woods, up), isClear: () => true });
    assert.ok(spot && length(spot) > footing.waterRadius && distanceBetween(spot, at) < steps, `the page ${chapter} has no place at ${way}`);
  }
});
