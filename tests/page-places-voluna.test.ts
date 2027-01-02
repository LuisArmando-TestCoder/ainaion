/** @central Every page whose story belongs to a landmark of Voluna can come down there: whoever stands at the outlook and turns round sees dry and free ground in reach with open sky over it, in the very land a visitor walks and among the trees that stand in it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAGE_LAYING, PAGE_PLACES } from '../src/app/page-places.ts';
import { lensOf } from '../src/app/portal-views.ts';
import { isFreeSpot, isLandmark, landmarksPatiently } from '../src/app/voluna-outlooks.ts';
import { add, distanceBetween, hurried, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, createWoods, PAGE_SPOT, pageSpot, type PageView, seaRadiusOf, seenBy, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const voluna = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const landmarks = hurried(landmarksPatiently(voluna));
const woods = createWoods(voluna, { isClear: () => true, pathMetres: () => 4 });
const sea = seaRadiusOf(voluna);
const steps = Math.max(...PAGE_SPOT.rings) + PAGE_SPOT.inReach;

const viewFrom = (feet: Vec3, toward: Vec3): PageView => {
  const up = normalize(feet);
  const target = add(feet, scale(up, 1.3));
  const eye = add(target, add(scale(toward, -4.5), scale(up, 1.2)));
  return { eye, toward: sub(target, eye), sees: seenBy(lensOf({ eye, target, up, fieldOfView: 0.9 }, 16 / 9)), isClear: () => true };
};

test('every page at a landmark of Voluna can come down before whoever looks round there', () => {
  const pages = Object.entries(PAGE_PLACES).flatMap(([chapter, way]) => (isLandmark(way) ? [{ chapter, way }] : []));
  assert.ok(pages.length > 5);
  for (const { chapter, way } of pages) {
    const [landmark] = landmarks[way];
    assert.ok(landmark, `the page ${chapter} belongs to ${way}, which Voluna does not have`);
    const feet: Vec3 = scale(landmark.up, surfaceRadius(voluna, landmark.up));
    hurried(woods.growNear(landmark.up, PAGE_LAYING.planted));
    const ahead = normalize(tangentPart(landmark.toward, landmark.up));
    const spots = Array.from({ length: 8 }, (_, turn) => pageSpot(viewFrom(feet, rotateAround(ahead, landmark.up, (turn * Math.PI) / 4)), feet, { floorAt: (up) => surfaceRadius(voluna, up), isDry: (ground) => length(ground) > sea, isFree: (up) => isFreeSpot(voluna, woods, up) })).filter((spot) => spot !== undefined);
    assert.ok(spots.length > 0, `the page ${chapter} cannot come down at ${way}`);
    assert.ok(spots.every(({ ground }) => distanceBetween(ground, feet) < steps));
  }
});
