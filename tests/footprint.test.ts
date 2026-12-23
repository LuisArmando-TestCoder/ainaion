import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { footprintStrength, type Footprint } from '../src/engine/physics/footprints.ts';
import { createSandFeed, createSandPlaces, packSand, type Wader } from '../src/engine/physics/sand-feed.ts';
import { footprintOffset, ploughFor, trailOffset } from '../src/engine/world/footprint.ts';
import { bedHolding, sandCellOf, sandCellOn, sandDirection, slump } from '../src/engine/world/sand-bed.ts';
import { SAND, SAND_FLOATS } from '../src/engine/world/sand-params.ts';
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
  assert.ok(footprintStrength(3600) < 0.001);
});

test('the ploughed trail conserves sand, and a slide ploughs wider and deeper than a walk', () => {
  const step = 0.0005;
  const walked = ploughFor(0);
  let net = 0;
  let dug = 0;
  for (let across = -1.2; across <= 1.2; across += step) {
    const offset = trailOffset(across, walked) * step;
    net += offset;
    dug += Math.min(offset, 0);
  }
  assert.ok(dug < 0);
  assert.ok(Math.abs(net) < Math.abs(dug) * 0.01, `net ${net} vs dug ${dug}`);
  assert.equal(trailOffset(0, walked), -TRAIL.depth);
  assert.ok(trailOffset(walked.width * 1.3, walked) > 0, 'no berm beside the trench');
  assert.ok(ploughFor(1).width > walked.width && ploughFor(1).depth > walked.depth);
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

test('the sand feed presses each print once, drags a furrow behind each low foot, and carries the bed over to a new face', () => {
  const spot = (x: number, y = 0): Vec3 => scale(normalize([x, y, 420]), 420);
  const print = (x: number): Footprint => ({ position: spot(x), forward: [1, 0, 0], side: 1, strength: 1 });
  const at = (x: number, liftL = 0, liftR = 0): Wader => ({
    position: spot(x),
    slide: 0,
    swim: 0,
    wading: 0,
    feet: [{ side: 'L', position: spot(x, 0.1), lift: liftL }, { side: 'R', position: spot(x, -0.1), lift: liftR }],
  });
  const prints = [print(0), print(0.7), print(1.4)];
  const feed = createSandFeed();
  const first = feed.next(at(0), prints, 3, 0);
  assert.equal(first.prints.length, 3);
  assert.equal(first.furrows.length, 0);
  assert.equal(feed.next(at(0), prints, 3, 1).furrows.length, 0);
  const walked = feed.next(at(0.05), [...prints, print(2.1)], 4, 2);
  assert.equal(walked.prints.length, 1);
  assert.equal(walked.furrows.length, 2);
  assert.ok(distanceBetween(walked.furrows[0]!.start, spot(0, 0.1)) < 1e-9 && distanceBetween(walked.furrows[0]!.end, spot(0.05, 0.1)) < 1e-9);
  const lifting = feed.next(at(0.1, TRAIL.dragHeight * 2, 0), prints, 4, 3);
  assert.equal(lifting.furrows.length, 2);
  assert.equal(lifting.furrows[0]!.plough.depth, 0, 'the furrow of a lifting foot did not taper to nothing');
  assert.ok(lifting.furrows[0]!.startDepth > 0);
  const swinging = feed.next(at(0.15, TRAIL.dragHeight * 2, 0), prints, 4, 3);
  assert.equal(swinging.furrows.length, 1, 'a foot lifted clear of the sand still dragged');
  assert.equal(swinging.furrows[0]!.startDepth, swinging.furrows[0]!.plough.depth);
  assert.ok(ploughFor(0, TRAIL.dragHeight / 2).depth < ploughFor(0, 0).depth);
  const far = feed.next(at(40), prints, 4, 3);
  assert.equal(far.furrows.length, 0);
  const moved = feed.next({ ...at(0), position: [420, 0, 0] }, [...prints, print(2.1)], 4, 4);
  assert.equal(moved.prints.length, 0, 'crossing to a new face pressed the old prints again');
  assert.notEqual(moved.face, first.face);
  assert.equal(moved.previousFace, first.face);
  assert.deepEqual(moved.previousCentre, far.centre);
  assert.equal(packSand(moved, new Float32Array(SAND_FLOATS))[9], first.face);
  assert.equal(packSand(walked, new Float32Array(SAND_FLOATS))[5], 3);
});

test('the bed of one cube face reads on across the seam, so a trail is never cut where faces meet', () => {
  const seam = normalize([1, 1, 0.2]);
  const justOver = normalize([0.98, 1, 0.2]);
  const own = sandCellOf(justOver);
  const neighbour = sandCellOf(normalize([1, 0.98, 0.2])).face;
  assert.notEqual(own.face, neighbour);
  const carried = sandCellOn(neighbour, justOver);
  assert.ok(carried);
  assert.ok(distanceBetween(sandDirection(carried), justOver) < 1e-12);
  const atSeam = sandCellOn(neighbour, seam)!;
  const step = Math.hypot(carried.x - atSeam.x, carried.y - atSeam.y) * SAND.cellMetres;
  const stretch = step / (distanceBetween(seam, justOver) * PLANET.radius);
  assert.ok(stretch > 1 && stretch < 2.5, `the bed stretches by ${stretch} at the seam`);
  assert.equal(sandCellOn(neighbour, scale(normalize([1, 1, 0.2]), -1)), null);
});

test('the trail is place independent: leaving for somewhere far starts another bed, and coming back resumes the first', () => {
  const standing = (position: Vec3): Wader => ({ position, slide: 0, swim: 0, wading: 0, feet: [] });
  const here = scale(normalize([0, 0, 1]), 420);
  const nearby = scale(normalize([3, 0, 420]), 420);
  const beyondThePortal = scale(normalize([0, 1, 0.2]), 420);
  const elsewhere = scale(normalize([1, 0.1, 0]), 420);
  const places = createSandPlaces();
  const first = places.next(standing(here), [], 0, 0);
  assert.equal(first.weather.keep, 0, 'a new bed starts clean');
  const home = places.active();
  assert.ok(places.next(standing(nearby), [], 0, 1).weather.keep > 0, 'walking on keeps the bed');
  assert.equal(places.active(), home);

  const crossed = places.next(standing(beyondThePortal), [], 0, 2);
  const away = places.active();
  assert.notEqual(away, home, 'the far side presses into another bed');
  assert.equal(crossed.weather.keep, 0);
  assert.equal(bedHolding(places.beds(), nearby, away), home, 'a view of the ground left behind still draws its bed');
  assert.equal(bedHolding(places.beds(), beyondThePortal, home), away);

  const back = places.next(standing(nearby), [], 0, 3);
  assert.equal(places.active(), home, 'coming back resumes the first bed');
  assert.ok(back.weather.keep > 0, 'and the trail left there is still in it');
  assert.deepEqual(back.previousCentre, places.beds()[home]!.centre);

  places.next(standing(elsewhere), [], 0, 4);
  assert.equal(places.active(), away, 'a third place takes the bed the being is not standing in');
  assert.equal(bedHolding(places.beds(), nearby, away), home);
});
