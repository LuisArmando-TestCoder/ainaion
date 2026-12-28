import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mayTowerOn, sitesOn } from '../src/app/survey.ts';
import { distanceBetween, length, scale, type Vec3 } from '../src/engine/math/index.ts';
import { biomeAt, BUTTERFLIES, BUTTERFLY_FLOATS, butterfliesOver, buildPlanet, clearOfGrounds, createGroundMap, createPaths, createRocks, GROUND_MAP, pathViewNear, PATHS, PLANET, ringAround, sandGrassAt, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';

const planet = buildPlanet(WORLD_SEED);
const isClear = clearOfGrounds(planet);
const rocks = createRocks(planet, isClear, mayTowerOn(planet, sitesOn(planet).home));
const paths = createPaths(planet, { isClear: (up, metres) => isClear(up, metres) && !rocks.near(up, metres), aside: rocks.clearOf });
const points = paths.flatMap((path) => path.points);
const map = createGroundMap(paths, rocks.all.map(({ up, reach }) => ({ up, radius: reach })));
const landAt = (up: Vec3) => biomeAt(scale(up, surfaceRadius(planet, up)), up, WORLD_SEED);
const metres = (a: Vec3, b: Vec3): number => distanceBetween(a, b) * PLANET.radius;

test('paths wind through the green and the sand grass for kilometres', () => {
  assert.ok(paths.reduce((sum, path) => sum + path.metres, 0) > 8000);
  assert.ok(points.filter((up) => landAt(up).meadow > 0.7).length > 300);
  const onSand = points.filter((up) => landAt(up).sand > 0.7);
  assert.ok(onSand.filter((up) => sandGrassAt(up, WORLD_SEED, PLANET.radius) > 0.5).length > onSand.length * 0.5, 'paths prefer the sand grass');
});

test('no path touches a rock, a garden, a sanctuary or water', () => {
  for (const up of points) {
    assert.ok(isClear(up, 1) && !rocks.near(up, 1), 'a path runs into something');
    assert.ok(surfaceRadius(planet, up) > PLANET.radius + TERRAIN.seaLevel, 'a path runs under water');
  }
});

test('a path bends gently and never jumps', () => {
  for (const { points: line } of paths) {
    for (let index = 1; index < line.length; index++) assert.ok(metres(line[index - 1]!, line[index]!) < PATHS.stepMetres * 4);
  }
});

test('the ground map knows how far the nearest path is', () => {
  const texel = (Math.PI * PLANET.radius) / 2 / GROUND_MAP.side;
  for (const up of points.filter((_, index) => index % 23 === 0)) {
    assert.ok(map.pathMetres(up) < texel);
    for (const beside of ringAround(up, 2.5, 8)) {
      const away = Math.min(...points.filter((point) => metres(point, beside) < 12).map((point) => metres(point, beside)));
      assert.ok(map.pathMetres(beside) <= away + texel, 'the map puts the path too far away');
    }
  }
});

test('the sand is partly thick grass and partly bare, with little in between', () => {
  const shares = Array.from({ length: 12000 }, (_, index): Vec3 => {
    const height = 1 - (2 * index + 1) / 12000;
    const ring = Math.sqrt(1 - height * height);
    return [ring * Math.cos(index * 2.39996), height, ring * Math.sin(index * 2.39996)];
  }).filter((up) => landAt(up).sand > 0.8).map((up) => sandGrassAt(up, WORLD_SEED, PLANET.radius));
  const thick = shares.filter((share) => share > 0.9).length / shares.length;
  const bare = shares.filter((share) => share < 0.02).length / shares.length;
  assert.ok(thick > 0.2 && thick < 0.5, `thick ${thick}`);
  assert.ok(bare > 0.4, `bare ${bare}`);
});

test('butterflies keep to the paths of the meadows', () => {
  const packed = butterfliesOver(paths, planet);
  const count = packed.length / BUTTERFLY_FLOATS;
  assert.ok(count > 300 && count <= BUTTERFLIES.most, `${count}`);
  for (let which = 0; which < count; which += 7) {
    const [x, y, z, own] = packed.subarray(which * BUTTERFLY_FLOATS);
    const at: Vec3 = [x!, y!, z!];
    const up = scale(at, 1 / length(at));
    assert.ok(own! >= 0 && own! <= 1);
    assert.ok(map.pathMetres(up) < 1);
    assert.ok(landAt(up).meadow > 0.5);
  }
});

test('the menu finds a view along a path in the meadow and in the sand grass', () => {
  assert.ok(pathViewNear(paths, planet, points[0]!, 'meadow'));
  assert.ok(pathViewNear(paths, planet, points[0]!, 'sand'));
});
