import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { footprintStrength, type Footprint } from '../src/engine/physics/footprints.ts';
import { createSandFeed, furrowInto } from '../src/engine/physics/sand-feed.ts';
import { footprintOffset, trailOffset } from '../src/engine/world/footprint.ts';
import { sandCellOf, sandDirection, slump } from '../src/engine/world/sand-bed.ts';
import { SAND } from '../src/engine/world/sand-params.ts';
import { PLANET, TRAIL } from '../src/engine/world/terrain-params.ts';

test('a footprint stamp conserves sand: the rim holds what the print removes', () => {
  const step = 0.002;
  let net = 0;
  let dug = 0;
  for (let along = -1; along <= 1; along += step) {
    for (let across = -0.6; across <= 0.6; across += step) {
      const offset = footprintOffset(along, across, 1) * step * step;
      net += offset;
      dug += Math.min(offset, 0);
    }
  }
  assert.ok(dug < 0);
  assert.ok(Math.abs(net) < Math.abs(dug) * 0.01, `net volume ${net} vs dug ${dug}`);
});

test('wind fills footprints back in over time', () => {
  assert.equal(footprintStrength(0), 1);
  assert.ok(footprintStrength(60) < 1 && footprintStrength(60) > footprintStrength(600));
  assert.ok(footprintStrength(1200) < 0.001);
});

test('the trail furrow conserves sand and fades with the prints it joins', () => {
  const step = 0.0005;
  let net = 0;
  let dug = 0;
  for (let across = -0.8; across <= 0.8; across += step) {
    const offset = trailOffset(across, 1) * step;
    net += offset;
    dug += Math.min(offset, 0);
  }
  assert.ok(dug < 0);
  assert.ok(Math.abs(net) < Math.abs(dug) * 0.01, `net ${net} vs dug ${dug}`);
  assert.equal(trailOffset(0, 1), -TRAIL.depth);
  assert.ok(Math.abs(trailOffset(0, footprintStrength(300))) < Math.abs(trailOffset(0, 1)) * 0.1);
});

const BED = 32;
const REPOSE_DROP = SAND.reposeSlope * SAND.cellMetres;

function settle(heights: Float32Array, passes: number): Float32Array {
  let bed = heights;
  for (let pass = 0; pass < passes; pass++) bed = slump(bed, BED, REPOSE_DROP, SAND.slumpRate);
  return bed;
}

function steepestDrop(bed: Float32Array): number {
  return Math.max(...Array.from(bed, (height, index) => Math.abs(height - bed[index - (index % BED) + ((index + 1) % BED)]!)));
}

test('a sharp pit in the sand slumps to its angle of repose and loses no sand', () => {
  const pit = new Float32Array(BED * BED);
  pit[BED * 16 + 16] = -0.08;
  const settled = settle(pit, 400);
  const total = (bed: Float32Array): number => bed.reduce((sum, height) => sum + height, 0);
  assert.ok(Math.abs(total(settled) - total(pit)) < 1e-5);
  assert.ok(steepestDrop(settled) <= REPOSE_DROP * 1.05);
  assert.ok(settled[BED * 16 + 16]! > -0.05 && settled[BED * 16 + 16]! < 0);
  assert.ok(settled[BED * 16 + 17]! < 0, 'the walls did not slide into the pit');
});

test('two marks pressed side by side collapse into one hollow', () => {
  const marks = new Float32Array(BED * BED);
  marks[BED * 16 + 15] = -0.08;
  marks[BED * 16 + 17] = -0.08;
  const settled = settle(marks, 400);
  assert.ok(settled[BED * 16 + 16]! < -0.002, 'the sand between the marks stayed untouched');
});

test('gentle shapes are left alone: sand only moves when it is too steep', () => {
  const gentle = Float32Array.from({ length: BED * BED }, (_, index) => 0.004 * Math.sin((2 * Math.PI * (index % BED)) / BED));
  assert.deepEqual(settle(gentle, 5), gentle);
});

test('every spot on the planet has one sand cell, and the cell leads back to the spot', () => {
  const spots: Vec3[] = [[1, 0.2, -0.3], [-0.4, 0.9, 0.1], [0.3, -0.2, -1], [0.5, 0.5, 0.71]];
  spots.map(normalize).forEach((spot) => {
    const back = sandDirection(sandCellOf(spot));
    assert.ok(distanceBetween(back, spot) < 1e-9);
  });
  const step = sandDirection({ ...sandCellOf([0, 0, 1]), x: sandCellOf([0, 0, 1]).x + 1 });
  assert.ok(Math.abs(distanceBetween(step, [0, 0, 1]) * PLANET.radius - SAND.cellMetres) < 1e-6);
});

test('the sand feed presses each print once, joins it to the path, and starts over on a new face', () => {
  const print = (x: number): Footprint => ({ position: scale(normalize([x, 0, 420]), 420), forward: [1, 0, 0], side: 1, strength: 1 });
  const prints = [print(0), print(0.7), print(1.4)];
  const feed = createSandFeed();
  const first = feed.next([0, 0, 420], prints, 3, 0);
  assert.equal(first.stamps.length, 3);
  assert.equal(first.stamps[0]!.furrow, null);
  assert.ok(first.stamps[2]!.furrow);
  assert.equal(feed.next([0, 0, 420], prints, 3, 1).stamps.length, 0);
  assert.equal(feed.next([0, 0, 420], [...prints, print(2.1)], 4, 2).stamps.length, 1);
  const moved = feed.next([420, 0, 0], [...prints, print(2.1)], 4, 3);
  assert.equal(moved.stamps.length, 4);
  assert.notEqual(moved.face, first.face);
  assert.equal(furrowInto([print(0), print(0.7), print(30)], 2), null);
});
