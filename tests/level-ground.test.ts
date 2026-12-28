/** @central The level heart of a salt flat is drawn with few corners and not at all in its own mirror. These tests hold that such ground is told by its height alone, that its few corners stay close to the round planet, and that nothing is sown where only salt lies, while the country beyond the shore is still asked for. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blotsShow, BLOT_FLOATS, packBlots } from '../src/engine/gpu/brea-pass.ts';
import type { GroundSpan } from '../src/engine/gpu/ground-spans.ts';
import { isLevelGround, LEVEL_GROUND, levelGroundStride } from '../src/engine/gpu/terrain-pass.ts';
import { scale, type Vec3 } from '../src/engine/math/index.ts';
import { LOD_STRIDES } from '../src/engine/mesh/chunk-indices.ts';
import { createGreenNear } from '../src/engine/world/green-near.ts';
import { faceDirection } from '../src/engine/world/cube-sphere.ts';
import { type Tile, tileBounds, tilesAround } from '../src/engine/world/ground-tiles.ts';
import { heightOf, WORLD_SEED } from '../src/engine/world/index.ts';
import { SUNWING_LAYER } from '../src/engine/world/sunwings.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const PLAN = { recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED };
const { shape, places } = VOLUNA_OF_THE_WORLD;
const SALT = places(WORLD_SEED).salt!.up;
const heightAt = heightOf(VOLUNA_OF_THE_WORLD);

const spanOver = (tile: Tile): GroundSpan => {
  const across = shape.chunksPerFace / tile.span;
  const heights = Array.from({ length: 81 }, (_, index) => {
    const [i, j] = [(index % 9) / 8, Math.floor(index / 9) / 8];
    return heightAt(...scale(faceDirection(tile.face, ((tile.column + i) / across) * 2 - 1, ((tile.row + j) / across) * 2 - 1), shape.radius), WORLD_SEED);
  });
  return { low: Math.min(...heights), high: Math.max(...heights) };
};

test('the heart of the salt is told from other ground, and its few corners stay within a finger of the round planet', () => {
  const pieces = tilesAround(shape, scale(SALT, shape.radius + 2)).filter(({ span }) => span <= 4).map((tile) => ({ ...tileBounds(shape, tile), span: spanOver(tile) }));
  const level = pieces.filter(isLevelGround);
  assert.ok(level.length > 10 && level.length < pieces.length, `${level.length} level pieces of ${pieces.length}`);
  for (const { angularRadius } of level) {
    const stride = levelGroundStride(shape, angularRadius);
    assert.ok(stride === 0 || (angularRadius * shape.radius * Math.SQRT2 * LOD_STRIDES[stride]!) / shape.chunkQuads <= LEVEL_GROUND.widestQuad);
  }
  assert.ok(LEVEL_GROUND.widestQuad ** 2 / (4 * shape.radius) < 0.015);
});

test('nothing is looked for in the air over the salt, and all of it beyond the shore', () => {
  const greenNear = createGreenNear(PLAN, SUNWING_LAYER.fadeEnd);
  assert.equal(greenNear(scale(SALT, shape.radius + 2)), false);
  assert.equal(greenNear(scale(places(WORLD_SEED)['giant-forest']!.up, shape.radius + 2)), true);
});

test('black liquid behind the eyes costs no picture, and any part of it before them does', () => {
  const packed = new Float32Array(BLOT_FLOATS);
  const count = packBlots([{ from: [0, 0, 0], to: [1, 0, 0], fromRadius: 2, toRadius: 1, wet: 1, smoke: 1, smokeMetres: 40, seed: 0 }], packed);
  const seesOnly = (at: Vec3) => (middle: Vec3, reach: number): boolean => Math.hypot(middle[0] - at[0], middle[1] - at[1], middle[2] - at[2]) < reach;
  assert.equal(blotsShow(packed, count, seesOnly([0, 40, 0])), true);
  assert.equal(blotsShow(packed, count, seesOnly([0, 90, 0])), false);
  assert.equal(blotsShow(packed, 0, () => true), false);
});
