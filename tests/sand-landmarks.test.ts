import assert from 'node:assert/strict';
import { test } from 'node:test';
import { biomeAt } from '../src/engine/world/biome.ts';
import { inPillarField, LANDMARKS, nearestPillarField, PILLAR_STONE, PILLARS, SAND_SOLID_KINDS, SAND_SOLIDS } from '../src/engine/world/sand-landmarks.ts';
import { loftBounds } from '../src/engine/world/loft.ts';
import { SOLIDS_EACH } from '../src/engine/world/solid-set.ts';
import { paintOf } from '../src/engine/world/palettes.ts';
import { surfaceHeight } from '../src/engine/world/ground.ts';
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

test('pillars are painted from the palette that rules the sand', () => {
  assert.doesNotThrow(() => paintOf('sand', PILLARS.paint));
});

test('a pillar stands on its base, carries its capital and leaves no gap between them', () => {
  assert.deepEqual(Object.keys(SAND_SOLIDS), [...SAND_SOLID_KINDS]);
  const reach = (kind: (typeof SAND_SOLID_KINDS)[number]) => loftBounds(SAND_SOLIDS[kind].parts[0]!.shape);
  assert.ok(reach('pillar base').low[1] < 0, 'the base floats');
  assert.ok(reach('pillar capital').low[1] < 0, 'the capital floats over the shaft');
  assert.ok(Math.abs(reach('pillar shaft').high[1] - 1) < 1e-9, 'a shaft is drawn as long as it is told to be');
  const drum = reach('fallen drum');
  assert.ok(Math.abs(drum.high[0] - drum.low[0] - 1) < 1e-9, 'a drum is drawn as long as it is told to be');
  assert.ok(PILLARS.heightMin * PILLARS.brokenKeeps * 0.5 > PILLARS.baseHeight, 'a broken pillar would be shorter than its own base');
});

test('the furthest pillar and drum still fit in the room each kind of solid has', () => {
  const across = LANDMARKS.fadeEnd * 2 / (LANDMARKS.spacing * PILLARS.gridCells);
  const most = Math.PI * (across / 2) ** 2 * PILLARS.standingShare;
  assert.ok(most < SOLIDS_EACH);
  assert.ok(most * PILLARS.brokenShare * 2 < SOLIDS_EACH);
});

test('the flutes of a pillar are hollow and not flat', () => {
  const { flute, worn, sides } = PILLAR_STONE;
  assert.ok(1 - flute * Math.min(worn, 1 - worn) < Math.cos((2 * Math.PI) / sides.fluted));
});
