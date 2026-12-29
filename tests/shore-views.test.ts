/** @central The shore finder serves any land and any water. On made-up planets of several sizes these tests hold that whoever stands on a shore it found is within the land, dry, free of what stands there already, and looks out over the water with the land at one side. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, dot, hurried, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { SHORE_VIEW, type ShoreLand, type ShoreView, shoresPatiently } from '../src/engine/world/shore-views.ts';

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const SPOTS = 12000;
const LAKE_SHARE = 0.4;
const RADII = [430, 1200, 4767];
const middle = normalize([0.3, 0.8, -0.5]);
const country = normalize([1, 0.1, 0.2]);

const spots: readonly Vec3[] = Array.from({ length: SPOTS }, (_, index) => {
  const height = 1 - (2 * index + 1) / SPOTS;
  const ring = Math.sqrt(1 - height * height);
  return [ring * Math.cos(index * GOLDEN_TURN), height, ring * Math.sin(index * GOLDEN_TURN)];
});
const roundLake = (radius: number): ShoreLand => ({
  radius,
  ahead: [0, 0, 1],
  metresFromWater: (up) => (Math.acos(dot(up, middle)) - LAKE_SHARE) * radius,
  inside: (up) => dot(up, country) * radius,
  isFree: () => true,
});
const found = (land: ShoreLand, view: ShoreView = SHORE_VIEW) => hurried(shoresPatiently(land, spots, view));
const ahead = (up: Vec3, toward: Vec3, metres: number, radius: number): Vec3 => normalize(add(scale(up, radius), scale(toward, metres)));

test('a shore is dry, in its land, and looks over the water on a planet of any size', () => {
  for (const radius of RADII) {
    const land = roundLake(radius);
    const shores = found(land);
    assert.ok(shores.length > 0, `no shore on a planet of ${radius} m`);
    for (const { up, toward, worth } of shores) {
      const metres = land.metresFromWater(up);
      assert.ok(metres >= SHORE_VIEW.stands[0] && metres <= SHORE_VIEW.stands[1]);
      assert.ok(worth === land.inside(up) && worth > SHORE_VIEW.insideFrom);
      assert.ok(Math.abs(dot(up, toward)) < 1e-9 && land.metresFromWater(ahead(up, toward, SHORE_VIEW.looksOver, radius)) < 0, 'the water lies ahead');
    }
  }
});

test('nobody is sent where something stands already', () => {
  const land = roundLake(1200);
  const taken = found(land)[0]!.up;
  const isFree = (up: Vec3): boolean => dot(up, taken) < Math.cos(0.1);
  const shores = found({ ...land, isFree });
  assert.ok(shores.length > 0 && shores.every(({ up }) => isFree(up)));
});

test('the view decides how far from the water one stands', () => {
  const land = roundLake(4767);
  const view = { ...SHORE_VIEW, stands: [60, 90] } as const;
  const shores = found(land, view);
  assert.ok(shores.length > 0 && shores.every(({ up }) => land.metresFromWater(up) >= 60 && land.metresFromWater(up) <= 90));
});

test('a land that never meets the water has no shore', () => {
  assert.deepEqual(found({ ...roundLake(1200), inside: () => -1 }), []);
});
