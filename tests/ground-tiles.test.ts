/** @central A planet too large to keep whole is drawn in tiles. These tests hold that the tiles leave no gap and no overlap, are fine underfoot and few in number wherever the eyes go, that a step bakes only what is new, and that the first planet needs none of it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { faceSpotOf } from '../src/engine/world/cube-sphere.ts';
import { createTileBook, GROUND_TILES, isTiled, tileBounds, tilesAround, tileUnder } from '../src/engine/world/ground-tiles.ts';
import { buildPlanet, FIRST_PLANET, firstPlan, isOpenAt, surfaceRadius } from '../src/engine/world/index.ts';
import { ALONG_THE_FLAT, FLAT_LEVEL, HOLE_EDGE, LARGE, ON_THE_FLAT } from './support/large-planet.ts';

const SEED = 5;
const { shape } = LARGE;
const EYE_HEIGHT = 12;

const directions = (count: number): Vec3[] => {
  const dice = createRng(SEED);
  return Array.from({ length: count }, () => normalize([dice() - 0.5, dice() - 0.5, dice() - 0.5]));
};

const eyeOver = (up: Vec3, metres = EYE_HEIGHT): Vec3 => scale(up, shape.radius + metres);

test('the tiles lie side by side over the whole planet, and the tree finds the one under any direction', () => {
  for (const up of directions(12)) {
    const book = createTileBook(shape);
    book.attend(eyeOver(up));
    const shown = book.shown();
    const area = [...shown.values()].reduce((sum, { span }) => sum + span * span, 0);
    assert.equal(area, 6 * shape.chunksPerFace ** 2);
    for (const spot of directions(400).map((direction) => faceSpotOf(direction))) {
      const { face, column, row, span } = shown.get(tileUnder(book.header(), spot))!;
      const tiles = shape.chunksPerFace / span;
      assert.deepEqual([face, column, row], [spot.face, Math.floor(spot.across * tiles), Math.floor(spot.along * tiles)]);
    }
  }
});

test('the ground is finest underfoot and never needs more room than there is', () => {
  for (const up of directions(60)) {
    for (const metres of [2, 60, 900, 20000]) assert.ok(tilesAround(shape, eyeOver(up, metres)).length <= GROUND_TILES.slots);
    const eye = eyeOver(up);
    const near = tilesAround(shape, eye).filter((tile) => {
      const { center, angularRadius } = tileBounds(shape, tile);
      return distanceBetween(eye, scale(center, shape.radius)) < angularRadius * shape.radius;
    });
    assert.ok(near.length > 0 && near.every(({ span }) => span === 1));
  }
});

test('a step bakes nothing, and a walk only the tiles that are new', () => {
  const book = createTileBook(shape);
  const first = book.attend(eyeOver(ON_THE_FLAT));
  assert.equal(first.fresh.length, book.shown().size);
  assert.equal(book.attend(eyeOver(normalize([ON_THE_FLAT[0] + 1e-4, ON_THE_FLAT[1], ON_THE_FLAT[2]]))).changed, false);
  const before = new Map(book.shown());
  const walked = book.attend(eyeOver(normalize([ON_THE_FLAT[0] + 0.02, ON_THE_FLAT[1], ON_THE_FLAT[2]])));
  assert.ok(walked.changed && walked.fresh.length > 0 && walked.fresh.length < book.shown().size / 2, `${walked.fresh.length} of ${book.shown().size}`);
  const fresh = new Set(walked.fresh);
  for (const [slot, tile] of book.shown()) if (!fresh.has(slot)) assert.deepEqual(before.get(slot), tile);
});

test('a planet that cannot be halved down to its chunks is refused by name', () => {
  assert.throws(() => createTileBook({ ...shape, chunksPerFace: 100 }), /power of two/);
});

test('an opening is one place for walking and for drawing, and only its own planet has it', () => {
  const plan = { recipe: LARGE, seed: SEED };
  const beside = normalize([0, 1, 2].map((axis) => ON_THE_FLAT[axis]! + (ALONG_THE_FLAT[axis]! * (HOLE_EDGE + 5)) / shape.radius) as unknown as Vec3);
  assert.deepEqual([isOpenAt(plan, ON_THE_FLAT), isOpenAt(plan, beside), isOpenAt(firstPlan(SEED), ON_THE_FLAT)], [true, false, false]);
  assert.ok(Math.abs(surfaceRadius(buildPlanet(SEED, LARGE), beside) - shape.radius - FLAT_LEVEL) < 1e-3);
  assert.match(terrainWgsl(plan), /openedAt\(p\) \|\| openHere\(normalize\(p\)\) > 0\.5/);
});

test('nothing that only the first planet has is painted on another', () => {
  assert.equal(isTiled(FIRST_PLANET.shape), false);
  assert.doesNotMatch(terrainWgsl({ recipe: LARGE, seed: SEED }), /sierraNear|mountNear|saltOn/);
});
