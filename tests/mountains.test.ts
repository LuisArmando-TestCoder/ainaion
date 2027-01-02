import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mayTowerOn, sitesOn, TOWERS_KEEP_OFF } from '../src/app/survey.ts';
import { cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { trailWorks } from '../src/engine/mesh/mountain-works.ts';
import { matterOf, WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { bareAt, buildPlanet, createFences, FENCE, gardenSites, hangingWoods, PLANET, ringAround, rockModels, rockSkin, ROCK_KINDS, sierraLift, SIERRA_TRAIL, sierrasOf, SIERRA, SIERRA_SITES, sierraTrails, surfaceRadius } from '../src/engine/world/index.ts';

const SEED = 7;
const planet = buildPlanet(SEED);
const models = rockModels(SEED);
const trails = sierraTrails(planet);
const metres = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;

test('coloured ranges stand apart from each other and from every garden, and end where the meadow begins', () => {
  const sierras = sierrasOf(SEED);
  assert.ok(sierras.length >= 2);
  sierras.forEach(({ up }, index) => {
    sierras.slice(index + 1).forEach((other) => assert.ok(metres(up, other.up) >= SIERRA_SITES.apart - 1));
    gardenSites(SEED).forEach(({ centre }) => assert.ok(metres(up, normalize(centre)) >= SIERRA_SITES.fromGardens - 1));
    ringAround(up, SIERRA.reach + SIERRA.edgeWanders, 24).filter((point) => sierras.every((other) => metres(point, other.up) > SIERRA.reach + SIERRA.edgeWanders - 1)).forEach((point) => {
      assert.equal(sierraLift(point, SEED), 0);
      assert.equal(bareAt(point, SEED), 0);
    });
    assert.ok(ringAround(up, 14, 24).some((point) => sierraLift(point, SEED) > 5));
  });
});

test('nothing tall may stand near the first scene or a garden', () => {
  const { home } = sitesOn(planet);
  const mayTower = mayTowerOn(planet, home);
  ringAround(home, TOWERS_KEEP_OFF.home - 2, 40).forEach((point) => assert.ok(!mayTower(point)));
  gardenSites(SEED).forEach(({ centre }) => assert.ok(!mayTower(normalize(centre))));
  sierrasOf(SEED).forEach(({ up }) => assert.ok(metres(up, home) > TOWERS_KEEP_OFF.home));
});

test('trails run on the ground of their range, and their fences stand beside them and are solid', () => {
  const fences = createFences(planet, trails);
  for (const { sierra, path, posts, rails, spans } of trails) {
    assert.ok(posts.length > 40 && rails.length > posts.length);
    path.points.forEach((point) => assert.ok(fences.topAt(point) < surfaceRadius(planet, point) + SIERRA_TRAIL.logThick + 2 * SIERRA_TRAIL.logLies, 'a fence stands in the way'));
    const [from, to] = spans[Math.floor(spans.length / 2)]!;
    const [x, y] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const middle = normalize([0, 1, 2].map((axis) => sierra.up[axis]! + (sierra.ahead[axis]! * x + sierra.aside[axis]! * y) / PLANET.radius) as unknown as Vec3);
    assert.ok(Math.abs(fences.topAt(middle) - surfaceRadius(planet, middle) - FENCE.tall) < 1e-9);
  }
});

test('works on the mountains are clean triangles with unit normals and a known matter', () => {
  for (const mesh of trails.map(trailWorks)) {
    assert.equal(mesh.length % (WORK_VERTEX_FLOATS * 3), 0);
    assert.ok(mesh.length / WORK_VERTEX_FLOATS < 60000);
    for (let at = 0; at < mesh.length; at += WORK_VERTEX_FLOATS) {
      assert.ok(Math.abs(Math.hypot(mesh[at + 3]!, mesh[at + 4]!, mesh[at + 5]!) - 1) < 1e-3);
      assert.ok(matterOf(mesh[at + 9]!) !== undefined);
    }
  }
});

test('small trees hold on to every pillar', () => {
  const up = normalize([-0.318, 0.549, -0.773]);
  const ahead = normalize(sub([0, 1, 0], scale(up, up[1])));
  const at = { foot: scale(up, PLANET.radius), up, ahead, aside: cross(ahead, up), size: 1, own: 0.5 };
  const all = models.flatMap((model, index) => (model.kind === 'pillar' || model.kind === 'bluff' ? [{ ...at, kind: model.kind, model: index, reach: ROCK_KINDS[model.kind].reach, top: model.top }] : []));
  const woods = hangingWoods({ all, models, skins: models.map((model) => rockSkin(model, SEED)) });
  assert.equal(woods.length, all.length);
  woods.forEach(({ trees }) => {
    assert.ok(trees.length > 6);
    trees.forEach(({ foot }) => assert.ok(distanceBetween(foot, scale(up, dot(foot, up))) < ROCK_KINDS.bluff.reach));
  });
});
