import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHeadingLatch, steerIntent, STILL } from '../src/app/steering.ts';
import { mayTowerOn, sitesOn, TOWERS_KEEP_OFF } from '../src/app/survey.ts';
import { createWayKeeper, turnedFrom } from '../src/app/way-keeping.ts';
import { distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { templeWorks, trailWorks } from '../src/engine/mesh/mountain-works.ts';
import { WORK_MATTERS, WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { bareAt, buildPlanet, CARVED_STAIR, createFences, FENCE, gardenSites, hangingWoods, onStair, placeOn, PLANET, ringAround, rockModels, rocksFrom, ROCK_KINDS, type Rock, sierraLift, sierrasOf, SIERRA, SIERRA_SITES, sierraTrails, stairHeight, surfaceRadius, treadAt } from '../src/engine/world/index.ts';

const SEED = 7;
const planet = buildPlanet(SEED);
const models = rockModels(SEED);
const trails = sierraTrails(planet);
const metres = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;

function lone(): { readonly temple: Rock; readonly topAt: (direction: Vec3) => number } {
  const up = normalize([-0.318, 0.549, -0.773]);
  const ahead = normalize(sub([0, 1, 0], scale(up, up[1])));
  const [ax, ay, az] = ahead;
  const aside: Vec3 = [ay * up[2] - az * up[1], az * up[0] - ax * up[2], ax * up[1] - ay * up[0]];
  const model = models.findIndex(({ kind }) => kind === 'temple');
  const temple: Rock = { kind: 'temple', model, foot: scale(up, PLANET.radius), up, ahead, aside, size: 1, reach: models[model]!.widest, top: models[model]!.top, own: 0.5 };
  const rocks = rocksFrom(planet, models, [[temple], [], [], []], () => true);
  return { temple, topAt: rocks.topAt };
}

test('holding one stick from the foot of a carved stair leads all the way up to the temple', () => {
  const { temple, topAt } = lone();
  const land: Ground = { under: (direction) => ({ radius: Math.max(PLANET.radius, topAt(direction)) }) };
  const [start, onward] = [[CARVED_STAIR.outerFoot - 1.5, 0, -9], [CARVED_STAIR.outerFoot - 1.5, 0, 1]].map((at) => normalize(placeOn(temple, at as unknown as Vec3)));
  const simulation = createSimulation(land, start);
  simulation.teleport(start!, sub(onward!, start!));
  const latch = createHeadingLatch();
  const keeper = createWayKeeper([temple], []);
  const held = { ...STILL, ahead: 1 };
  let highest = 0;
  for (let step = 0; step < 60 * 75 && highest < CARVED_STAIR.tall - 0.1; step++) {
    const walker = simulation.walker();
    const bend = (wanted: Vec3): Vec3 => {
      const bent = keeper.bent(wanted, walker.position);
      if (bent !== wanted) latch.carry(turnedFrom(wanted, bent, normalize(walker.position)));
      return bent;
    };
    simulation.step(steerIntent(held, latch.reference(held, walker.forward, normalize(walker.position)), walker, bend), 1 / 60);
    assert.ok(!simulation.walker().blocked, `stopped at ${highest.toFixed(1)} m`);
    highest = Math.max(highest, Math.hypot(...simulation.walker().position) - PLANET.radius);
  }
  assert.ok(highest >= CARVED_STAIR.tall - 0.1, `only ${highest.toFixed(1)} m`);
});

test('every step of the stair can be taken with one stride', () => {
  let before = 0;
  for (let share = 0.002; share < CARVED_STAIR.climbs; share += 0.002) {
    const [ahead, height, aside] = onStair(share, 0);
    assert.equal(treadAt(ahead, aside), height);
    assert.ok(height - before <= CARVED_STAIR.rise + 1e-9 && height >= before - 1e-9);
    assert.ok(Math.abs(height - stairHeight(share)) <= CARVED_STAIR.rise);
    before = height;
  }
});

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
    path.points.forEach((point) => assert.equal(fences.topAt(point), -Infinity));
    const [from, to] = spans[Math.floor(spans.length / 2)]!;
    const [x, y] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const middle = normalize([0, 1, 2].map((axis) => sierra.up[axis]! + (sierra.ahead[axis]! * x + sierra.aside[axis]! * y) / PLANET.radius) as unknown as Vec3);
    assert.ok(Math.abs(fences.topAt(middle) - surfaceRadius(planet, middle) - FENCE.tall) < 1e-9);
  }
});

test('works on the mountains are clean triangles with unit normals and a known matter', () => {
  for (const mesh of [templeWorks(), ...trails.map(trailWorks)]) {
    assert.equal(mesh.length % (WORK_VERTEX_FLOATS * 3), 0);
    assert.ok(mesh.length / WORK_VERTEX_FLOATS < 60000);
    for (let at = 0; at < mesh.length; at += WORK_VERTEX_FLOATS) {
      assert.ok(Math.abs(Math.hypot(mesh[at + 3]!, mesh[at + 4]!, mesh[at + 5]!) - 1) < 1e-3);
      assert.ok(WORK_MATTERS[mesh[at + 9]!] !== undefined);
    }
  }
});

test('small trees hold on to every pillar', () => {
  const up = normalize([-0.318, 0.549, -0.773]);
  const { temple } = lone();
  const all = models.flatMap((model, index) => (model.kind === 'pillar' || model.kind === 'bluff' ? [{ ...temple, kind: model.kind, model: index, reach: ROCK_KINDS[model.kind].reach, top: model.top }] : []));
  const woods = hangingWoods({ all, models });
  assert.equal(woods.length, all.length);
  woods.forEach(({ trees }) => {
    assert.ok(trees.length > 6);
    trees.forEach(({ foot }) => assert.ok(distanceBetween(foot, scale(up, dot(foot, up))) < ROCK_KINDS.bluff.reach));
  });
});
