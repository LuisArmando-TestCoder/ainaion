import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPath, PATH_GRID, type Path, type Terrain } from '../src/engine/life/pathfinding.ts';
import { DUNE_SKINK } from '../src/engine/life/species.ts';
import { distanceBetween, mix, normalize } from '../src/engine/math/vec3.ts';
import { FLAT, localOf, pointAt, shapedTerrain, SPHERE_RADIUS, type Local } from './support/terrains.ts';

const WALL_HEIGHT = 3;
const SAMPLES_PER_METRE = 20;
const request = (east: number, north: number) => ({ from: pointAt(0, 0), to: pointAt(east, north), maxSlope: DUNE_SKINK.maxSlope });

const wall = ({ east, north }: Local): boolean => east > 4.3 && east < 5.3 && Math.abs(north) < 7.7;
const ring = ({ east, north }: Local): boolean => Math.abs(Math.hypot(east - 12, north) - 3) < 0.6;
const lake = ({ east, north }: Local): boolean => Math.hypot(east - 7, north) < 4;

const walled = (blocked: (local: Local) => boolean): Terrain => shapedTerrain((local) => (blocked(local) ? WALL_HEIGHT : 0));

function crossesWhere(path: Path, forbidden: (local: Local) => boolean): boolean {
  return path.waypoints.slice(1).some((point, index) => {
    const before = path.waypoints[index];
    const samples = Math.ceil(distanceBetween(before, point) * SAMPLES_PER_METRE);
    return Array.from({ length: samples + 1 }, (_, k) => mix(before, point, k / samples)).some((sample) => forbidden(localOf(normalize(sample))));
  });
}

test('an open straight path is a single segment to the target', () => {
  const path = findPath(FLAT, request(10, 4));
  assert.ok(path.reaches);
  assert.equal(path.waypoints.length, 2);
  assert.ok(distanceBetween(path.waypoints[1], pointAt(10, 4)) < 1e-9);
});

test('a path goes around a wall and still reaches the target', () => {
  const terrain = walled(wall);
  const path = findPath(terrain, request(10, 0));
  assert.ok(path.reaches);
  assert.ok(distanceBetween(path.waypoints.at(-1)!, pointAt(10, 0)) < 1e-9);
  assert.equal(crossesWhere(path, wall), false, 'the path climbs over the wall');
});

test('a path never wades into water', () => {
  const terrain = shapedTerrain((local) => (lake(local) ? -2 : 0), SPHERE_RADIUS - 1);
  const path = findPath(terrain, request(14, 0));
  assert.ok(path.reaches);
  assert.equal(crossesWhere(path, lake), false, 'the path crosses the lake');
});

test('an enclosed target is not reached and the path stops at the nearest reachable ground', () => {
  const terrain = walled(ring);
  const path = findPath(terrain, request(12, 0));
  assert.equal(path.reaches, false);
  const end = path.waypoints.at(-1)!;
  assert.ok(distanceBetween(end, pointAt(12, 0)) < 3 + 0.6 + 2 * PATH_GRID.cell, `stopped ${distanceBetween(end, pointAt(12, 0)).toFixed(2)} m away`);
  assert.equal(crossesWhere(path, ring), false);
});

test('a target beyond the planning grid is approached along the way', () => {
  const path = findPath(FLAT, request(200, 0));
  assert.equal(path.reaches, false);
  assert.ok(distanceBetween(path.waypoints.at(-1)!, pointAt(200, 0)) < 200 - PATH_GRID.half * PATH_GRID.cell + PATH_GRID.cell);
});
