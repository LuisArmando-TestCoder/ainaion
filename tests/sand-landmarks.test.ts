import assert from 'node:assert/strict';
import { test } from 'node:test';
import { biomeAt } from '../src/engine/world/biome.ts';
import { CACTI, inPillarField, LANDMARK_TUBES, LANDMARK_VERTICES, nearestPillarField, PILLARS } from '../src/engine/world/sand-landmarks.ts';
import { paintOf } from '../src/engine/world/palettes.ts';
import { surfaceHeight } from '../src/engine/world/terrain.ts';
import { PLANET, TERRAIN, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const SEEDS = [WORLD_SEED, 11, 1234];

test('every seed has a pillar field in open, dry sand, and the search always finds the same one', () => {
  for (const seed of SEEDS) {
    const up = nearestPillarField([1, 0, 0], seed);
    assert.ok(up, `seed ${seed} has no pillar field in the sand`);
    assert.deepEqual(nearestPillarField([1, 0, 0], seed), up);
    assert.ok(inPillarField(up, seed));
    const rise = surfaceHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed);
    assert.ok(rise > TERRAIN.seaLevel);
    const radius = PLANET.radius + rise;
    assert.ok(biomeAt([up[0] * radius, up[1] * radius, up[2] * radius], up, seed).sand > 0.8);
  }
});

test('cacti and pillars are painted from the palette that rules the sand', () => {
  assert.doesNotThrow(() => paintOf('sand', CACTI.paint));
  assert.doesNotThrow(() => paintOf('sand', PILLARS.paint));
});

test('a landmark is five swept tubes: a cactus has room for its trunk and every arm, a pillar for shaft, base, capital and two drums', () => {
  assert.equal(LANDMARK_TUBES.tubes, 1 + CACTI.armsMost);
  assert.equal(LANDMARK_VERTICES, LANDMARK_TUBES.tubes * LANDMARK_TUBES.sides * LANDMARK_TUBES.segments * 6);
  assert.ok(PILLARS.heightMin * PILLARS.brokenKeeps * 0.5 > PILLARS.baseHeight, 'a broken pillar would be shorter than its own base');
});
