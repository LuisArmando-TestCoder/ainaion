/** @central Meteorites fill the gap in Saturn's rings, stay inside it, orbit by the rings' own law and never touch the planet. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, length } from '../src/engine/math/vec3.ts';
import { rockTriangles } from '../src/engine/mesh/rock-mesh.ts';
import { alongAt, METEORITES, partedOffset, strandPlace } from '../src/engine/world/meteorites.ts';
import { driftSpeed, SATURN } from '../src/engine/world/saturn.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const HIGHEST_CLOUD = PLANET.radius + 92;
const BIGGEST = METEORITES.boulderMetres[1] * 1.6;
const offsets = Array.from({ length: 80 }, (_, index) => (index / 39.5 - 1) * METEORITES.halfWidthMetres);

test('no meteorite comes near the clouds, wherever it is on its orbit', () => {
  for (const offset of offsets) {
    for (let along = -3000; along <= 3000; along += 10) assert.ok(length(strandPlace(offset, along, 0)) - BIGGEST > HIGHEST_CLOUD, `${offset} ${along}`);
  }
});

test('the strand parts around the planet but never leaves the gap', () => {
  const half = SATURN.gapHalfKilometres * SATURN.metresPerKilometre;
  for (const offset of offsets) {
    for (let along = -METEORITES.reachMetres; along <= METEORITES.reachMetres; along += 100) assert.ok(Math.abs(partedOffset(offset, along)) < half);
    assert.ok(Math.abs(partedOffset(offset, 6000) - offset) < 1e-3);
  }
});

test('meteorites drift by the same law as the rings: ahead on the side of Saturn, behind on the other', () => {
  for (const offset of [-700, -200, 200, 700]) {
    const moved = alongAt(offset, 0, 10) - alongAt(offset, 0, 0);
    assert.ok(Math.abs(moved - driftSpeed(offset) * 10) < 1e-6 && Math.sign(moved) === -Math.sign(offset));
  }
});

test('a meteorite moves smoothly', () => {
  for (const offset of offsets) {
    for (let seconds = 0; seconds < 400; seconds += 1) {
      const [now, next] = [alongAt(offset, -900, seconds), alongAt(offset, -900, seconds + 1)];
      if (next < now === driftSpeed(offset) < 0) assert.ok(distanceBetween(strandPlace(offset, now, 0), strandPlace(offset, next, 0)) < 9);
    }
  }
});

test('a rock starts as an even round with every side facing out', () => {
  const triangles = rockTriangles(2);
  assert.equal(triangles.length, 20 * 16 * 9);
  for (let start = 0; start < triangles.length; start += 9) {
    const [a, b, c] = [0, 3, 6].map((corner) => [...triangles.subarray(start + corner, start + corner + 3)]) as [number[], number[], number[]];
    const [u, v] = [b.map((value, axis) => value - a[axis]!), c.map((value, axis) => value - a[axis]!)] as [number[], number[]];
    assert.ok((u[1]! * v[2]! - u[2]! * v[1]!) * a[0]! + (u[2]! * v[0]! - u[0]! * v[2]!) * a[1]! + (u[0]! * v[1]! - u[1]! * v[0]!) * a[2]! > 0);
  }
});
