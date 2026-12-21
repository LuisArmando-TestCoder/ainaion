import assert from 'node:assert/strict';
import { test } from 'node:test';
import { glowSize } from '../src/engine/gpu/composite-pass.ts';
import { treeUniform } from '../src/engine/gpu/glow-tree-pass.ts';
import { GLOW_DOWNSCALE } from '../src/engine/gpu/shaders/glow-tree.wgsl.ts';
import { dot, length, type Vec3 } from '../src/engine/math/vec3.ts';
import { filamentOf, GLOW_TREE, glowGain, headStart, strandsShown, inTreeFrame, siteAt, STRANDS_PER_FILAMENT, treeFlow, treeSiteNear, trunkRadiusAt, type Land } from '../src/engine/world/glow-tree.ts';
import { detailOf, startingScale, strugglingScale } from '../src/app/render-scale.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const START: Vec3 = [0, 1, 0];
const SEA = 425;
const flatLand = (radius: number): Land => ({ under: () => ({ radius }), sea: SEA });

test('light rises fast through the middle of the trunk and hardly at all outside it', () => {
  const midway = 0.3 * GLOW_TREE.canopyHeight;
  assert.ok(treeFlow(0, midway, GLOW_TREE.canopyTurn, false).upward > 0.9 * GLOW_TREE.riseSpeed);
  assert.ok(treeFlow(6 * trunkRadiusAt(midway), midway, GLOW_TREE.canopyTurn, false).upward < 0.1 * GLOW_TREE.riseSpeed);
});

test('the trunk pulls stray strands back in, and flares out at the roots', () => {
  const midway = 0.3 * GLOW_TREE.canopyHeight;
  assert.ok(treeFlow(3 * trunkRadiusAt(midway), midway, GLOW_TREE.canopyTurn, false).radial < 0);
  assert.ok(trunkRadiusAt(0) > 2 * trunkRadiusAt(midway));
});

test('the canopy rolls over like a smoke ring: out over the top, down the outside, back in underneath', () => {
  const { canopyHeight, canopyRadius, canopyTurn } = GLOW_TREE;
  assert.ok(treeFlow(canopyRadius, canopyHeight + 30, canopyTurn, false).radial > 0);
  assert.ok(treeFlow(canopyRadius + 40, canopyHeight, canopyTurn, false).upward < 0);
  assert.ok(treeFlow(canopyRadius, canopyHeight - 30, canopyTurn, false).radial < 0);
});

test('strands bound for space ignore the canopy and keep climbing far above it', () => {
  const high = 2 * GLOW_TREE.canopyHeight;
  const bound = treeFlow(0, high, GLOW_TREE.canopyTurn, true);
  assert.ok(bound.upward > 0.9 * GLOW_TREE.riseSpeed);
  assert.ok(bound.upward > 3 * treeFlow(0, high, GLOW_TREE.canopyTurn, false).upward);
  assert.equal(treeFlow(GLOW_TREE.canopyRadius, GLOW_TREE.canopyHeight + 30, GLOW_TREE.canopyTurn, true).radial <= 0, true);
});

test('the tree is enormous: its canopy opens above the air and its light reaches deep space', () => {
  assert.ok(GLOW_TREE.canopyHeight > PLANET.atmosphereHeight);
  assert.ok(GLOW_TREE.spaceHeight > PLANET.radius);
  assert.ok(GLOW_TREE.spaceLife * GLOW_TREE.riseSpeed > GLOW_TREE.spaceHeight);
});

test('the tree stands on dry land a walk away from the start', () => {
  const site = treeSiteNear(START, flatLand(SEA + 10));
  assert.ok(Math.abs(Math.acos(dot(site.up, START)) - GLOW_TREE.arcFromStart) < 1e-6);
  assert.ok(Math.abs(length(site.base) - (SEA + 10)) < 1e-9);
});

test('the tree skips a flooded spot for the next dry bearing', () => {
  const first = treeSiteNear(START, flatLand(SEA + 10)).up;
  const floodedThere: Land = { under: (direction) => ({ radius: dot(direction, first) > 0.999 ? SEA - 3 : SEA + 10 }), sea: SEA };
  const site = treeSiteNear(START, floodedThere);
  assert.ok(dot(site.up, first) < 0.999);
  assert.ok(length(site.base) > SEA + GLOW_TREE.driestMargin);
});

test('the tree frame is upright and square, so local height is height above the ground', () => {
  const site = siteAt([0.3, 0.8, -0.5], flatLand(SEA + 10));
  assert.ok(Math.abs(dot(site.east, site.up)) < 1e-9 && Math.abs(dot(site.north, site.up)) < 1e-9 && Math.abs(dot(site.east, site.north)) < 1e-9);
  assert.ok(Math.abs(length(inTreeFrame(site, [0, 50, 0])) - (SEA + 60)) < 1e-9);
});

test('strands share filaments evenly and are spaced along them so their streaks join into one line', () => {
  assert.ok(Number.isInteger(STRANDS_PER_FILAMENT));
  assert.ok(GLOW_TREE.streakOverlap >= 1);
  const onFirst = Array.from({ length: GLOW_TREE.strands }, (_, strand) => strand).filter((strand) => filamentOf(strand) === 0);
  assert.equal(onFirst.length, STRANDS_PER_FILAMENT);
  const starts = onFirst.map(headStart);
  assert.equal(starts[0], 0);
  starts.slice(1).forEach((start, index) => assert.ok(Math.abs(start - starts[index]! - 1 / STRANDS_PER_FILAMENT) < 1e-9));
  assert.ok(starts.at(-1)! < 1);
});

test('the glow is drawn at a reduced size and its uniform matches the shader struct', () => {
  assert.equal(glowSize(1280), 1280 / GLOW_DOWNSCALE);
  assert.ok(glowSize(1) >= 1);
  const uniform = treeUniform(siteAt(START, flatLand(SEA + 10)), 12, 0.05, 1);
  assert.equal(uniform.length, 16);
  assert.deepEqual([uniform[3], Math.fround(0.05), 1], [12, uniform[7], uniform[11]]);
});

test('a struggling machine draws fewer whole filaments, each brighter, and a fast one draws them all', () => {
  const sparse = strandsShown(detailOf(strugglingScale(), GLOW_TREE.sparsestDetail));
  assert.equal(strandsShown(detailOf(startingScale(), GLOW_TREE.sparsestDetail)), GLOW_TREE.strands);
  assert.equal(sparse, GLOW_TREE.strands * GLOW_TREE.sparsestDetail);
  assert.equal(sparse % STRANDS_PER_FILAMENT, 0);
  assert.equal(strandsShown(0), sparse);
  assert.equal(glowGain(1), 1);
  assert.ok(glowGain(GLOW_TREE.sparsestDetail) > 1);
});
