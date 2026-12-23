/** @central Space whales swim smoothly, stay between the clouds and the moon, never meet each other, and one is always up over home at the start. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cross, distanceBetween, dot, length, normalize, sub } from '../src/engine/math/vec3.ts';
import { whaleMesh } from '../src/engine/mesh/whale-mesh.ts';
import { SOLID_VERTEX_FLOATS } from '../src/engine/mesh/solid-mesh.ts';
import { FIRST_HOME, MOON } from '../src/engine/world/sky.ts';
import { NEBULA, NEBULA_STARS, packWhales, WHALE_FLOATS, whaleAt, WHALES } from '../src/engine/world/space-whale.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const HIGHEST_CLOUD = PLANET.radius + 92;
const DAY = 1440;

test('whales stay above the clouds and below the moon, whole body included', () => {
  for (const whale of WHALES) {
    for (let seconds = 0; seconds < whale.lapSeconds; seconds += 5) {
      const altitude = length(whaleAt(whale, seconds).at);
      assert.ok(altitude - whale.lengthMetres * 0.25 > HIGHEST_CLOUD, `${altitude}`);
      assert.ok(altitude + whale.lengthMetres * 0.25 < MOON.orbitRadius - MOON.radius, `${altitude}`);
    }
  }
});

test('whales never meet', () => {
  for (let seconds = 0; seconds < DAY * 5; seconds += 4) {
    WHALES.forEach((whale, index) => WHALES.slice(index + 1).forEach((other) => {
      const apart = distanceBetween(whaleAt(whale, seconds).at, whaleAt(other, seconds).at);
      assert.ok(apart > (whale.lengthMetres + other.lengthMetres) * 0.25, `${apart.toFixed(0)} m apart at ${seconds} s`);
    }));
  }
});

test('a whale glides: slow, along its heading, with an upright frame that never snaps', () => {
  for (const whale of WHALES) {
    let last = whaleAt(whale, 0);
    for (let seconds = 0.25; seconds < whale.lapSeconds; seconds += 0.25) {
      const pose = whaleAt(whale, seconds);
      const travelled = sub(pose.at, last.at);
      assert.ok(length(travelled) < 3.2, `${length(travelled) * 4} m/s`);
      assert.ok(dot(normalize(travelled), pose.heading) > 0.99);
      assert.ok(Math.abs(dot(pose.heading, pose.back)) < 1e-9);
      assert.ok(dot(pose.back, last.back) > 0.9995 && dot(pose.back, normalize(pose.at)) > 0.8);
      last = pose;
    }
  }
});

test('a whale is over home when the world opens', () => {
  const highest = Math.max(...WHALES.map((whale) => dot(normalize(whaleAt(whale, 0).at), FIRST_HOME)));
  assert.ok(highest > 0.95);
});

test('the stand-in whale is one length long with sound triangles', () => {
  const { vertices, indices } = whaleMesh();
  const count = vertices.length / SOLID_VERTEX_FLOATS;
  assert.ok(indices.every((index) => index < count) && vertices.every(Number.isFinite));
  assert.ok(indices.length / 3 < 6000);
  const along = Array.from({ length: count }, (_, index) => vertices[index * SOLID_VERTEX_FLOATS + 2]!);
  const long = Math.max(...along) - Math.min(...along);
  assert.ok(long > 1 && long < 1.15, `${long}`);
  assert.ok(length(cross([1, 0, 0], [0, 1, 0])) === 1);
});

test('the box of gas holds the whole whale and its embedded stars', () => {
  const { vertices } = whaleMesh();
  const isInside = (point: ArrayLike<number>, room: number): boolean => [0, 1, 2].every((axis) => point[axis]! > NEBULA.least[axis]! + room && point[axis]! < NEBULA.most[axis]! - room);
  for (let index = 0; index < vertices.length; index += SOLID_VERTEX_FLOATS) assert.ok(isInside(vertices.subarray(index, index + 3), 0.05));
  assert.ok(NEBULA_STARS.every(({ at }) => isInside(at, 0.1)));
});

test('whales are laid down farthest first, so nearer gas covers farther gas', () => {
  const packed = new Float32Array(WHALES.length * WHALE_FLOATS);
  const eye = whaleAt(WHALES[1]!, 40).at;
  packWhales(40, eye, packed);
  const away = WHALES.map((_, slot) => distanceBetween([packed[slot * WHALE_FLOATS]!, packed[slot * WHALE_FLOATS + 1]!, packed[slot * WHALE_FLOATS + 2]!], eye));
  assert.deepEqual(away, [...away].sort((a, b) => b - a));
});
