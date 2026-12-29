import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FARTHEST_ZOOM } from '../src/app/follow-camera.ts';
import { DISTANCE_UNIT } from '../src/engine/camera/index.ts';
import { createRockLists, ROCK_FINENESS } from '../src/engine/gpu/rock-lists.ts';
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { rockSurface } from '../src/engine/mesh/rock-surface.ts';
import { planetGround } from '../src/engine/physics/index.ts';
import { PURE } from '../src/engine/world/ground-kind.ts';
import { biomeAt, buildPlanet, clearingsOf, clearOfGrounds, createForest, createRocks, gardenSites, GARDENS, inPillarField, isBareSand, NO_ROCK, PLANET, ringAround, ROCK_LAND, ROCK_NAMES, rockModels, rockTopAt, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';

const planet = buildPlanet(WORLD_SEED);
const isClear = clearOfGrounds(planet);
const rocks = createRocks(planet, isClear);
const apart = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;
const MEADOW = ['boulder', 'pillar', 'bluff'];
const FINEST_WITHIN = 200;
const TOWERS = ['mesa', 'butte', 'spire', 'pillar', 'bluff'];
const towers = rocks.all.filter(({ kind }) => TOWERS.includes(kind));

test('the world has every kind of rock, from pebbles to mountains', () => {
  for (const kind of ROCK_NAMES) assert.ok(rocks.all.filter((rock) => rock.kind === kind).length >= 12, kind);
  const loose = rocks.all.filter(({ kind }) => kind === 'meteor').map(({ reach }) => reach);
  assert.ok(Math.max(...loose) > 20 * Math.min(...loose), 'meteors differ greatly in size');
});

test('no rock meets a garden, a sanctuary, water, a pillar, bare sand or another rock', () => {
  const kept = [...gardenSites(WORLD_SEED).map(({ centre }) => ({ up: normalize(centre), metres: GARDENS.radius })), ...clearingsOf(WORLD_SEED).map(({ up, radius }) => ({ up, metres: radius }))];
  for (const rock of rocks.all) {
    assert.ok(kept.every(({ up, metres }) => apart(up, rock.up) > metres + rock.reach), `${rock.kind} in a ground`);
    for (const point of [rock.up, ...ringAround(rock.up, rock.reach, 6)]) {
      assert.ok(surfaceRadius(planet, point) > PLANET.radius + TERRAIN.seaLevel, `${rock.kind} in water`);
      if (MEADOW.includes(rock.kind)) continue;
      assert.ok(!inPillarField(point, WORLD_SEED) && !isBareSand(point, WORLD_SEED), `${rock.kind} among pillars or on bare sand`);
    }
  }
  const large = rocks.all.filter(({ reach }) => reach > 0.8);
  for (const rock of large) for (const other of large) assert.ok(rock === other || apart(rock.up, other.up) > rock.reach + other.reach, `${rock.kind} in ${other.kind}`);
});

test('meadow rock stands in the meadow and canyon rock in the sand', () => {
  for (const { kind, up } of rocks.all) {
    const { meadow, sand } = biomeAt(scale(up, surfaceRadius(planet, up)), up, WORLD_SEED);
    assert.ok((MEADOW.includes(kind) ? meadow : sand) > ROCK_LAND.purest, kind);
  }
});

test('no tree grows into a rock', () => {
  const forest = createForest(planet, (direction, metres) => isClear(direction, metres) && !rocks.near(direction, metres));
  for (const { up } of towers.filter(({ kind }) => kind === 'bluff').slice(0, 4)) forest.plantFrom(up, 60);
  const trees = forest.plots().flatMap((plot) => plot.trees);
  assert.ok(trees.length > 50);
  for (const tree of trees) assert.ok(!rocks.near(tree.up, 0), 'a tree inside a rock');
});

test('what is seen is what is solid: the being stands on the drawn stone', () => {
  for (const model of rockModels(WORLD_SEED)) {
    const mesh = rockSurface(model);
    let checked = 0;
    for (let vertex = 0; vertex < mesh.length; vertex += 6 * 37) {
      const [x, y, z] = [mesh[vertex]!, mesh[vertex + 1]!, mesh[vertex + 2]!];
      const top = rockTopAt(model, x * 0.999, z * 0.999);
      assert.ok(top >= y - model.top * 0.02, `${model.kind}: drawn ${y} stood ${top}`);
      checked += 1;
    }
    assert.ok(checked > 10);
    assert.equal(rockTopAt(model, model.widest * 1.01, 0), NO_ROCK);
  }
});

test('no cliff leans out over the foot of its own rock', () => {
  for (const { kind, rings, segments, out } of rockModels(WORLD_SEED)) {
    if (!TOWERS.includes(kind)) continue;
    for (let segment = 0; segment < segments; segment++) {
      for (let ring = 1; ring < rings; ring++) assert.ok(out[ring * segments + segment]! <= out[segment]! + 0.1, kind);
    }
  }
});

test('no tower hangs over a dip: its whole drawn foot is under the ground', () => {
  for (const { kind, model, foot, up, ahead, aside, size } of towers) {
    const { segments, out, rise } = rocks.models[model]!;
    for (let segment = 0; segment < segments; segment++) {
      const angle = (segment / segments) * 2 * Math.PI;
      const parts = [Math.cos(angle) * out[segment]! * size, rise[segment]! * size, Math.sin(angle) * out[segment]! * size] as const;
      const corner = [0, 1, 2].map((axis) => foot[axis]! + ahead[axis]! * parts[0] + up[axis]! * parts[1] + aside[axis]! * parts[2]) as unknown as Vec3;
      const above = length(corner) - surfaceRadius(planet, normalize(corner));
      assert.ok(above < -0.15, `${kind} ${above.toFixed(2)} m over the ground`);
    }
  }
});

test('a rock is ground to stand on, a wall to stop at and stone under the feet', () => {
  const ground = planetGround(planet, undefined, undefined, undefined, undefined, rocks);
  for (const mesa of towers.filter(({ kind }) => kind === 'mesa').slice(0, 20)) {
    assert.ok(ground.under(mesa.up).radius > surfaceRadius(planet, mesa.up) + 6);
    assert.equal(ground.mixAt?.(mesa.up), PURE.rock);
    assert.ok(rocks.holds(scale(mesa.up, surfaceRadius(planet, mesa.up) + 2)));
    const beside = rocks.clearOf(mesa.up);
    assert.ok(!rocks.near(beside, 0));
    assert.ok(distanceBetween(beside, mesa.up) * PLANET.radius < mesa.reach + 3);
  }
});

test('every rock large enough to see is drawn once, finer when nearer, none over the horizon', () => {
  const rock = towers.find(({ kind }) => kind === 'mesa')!;
  const [near] = ringAround(rock.up, rock.reach + 20);
  const eye = scale(near!, surfaceRadius(planet, near!) + 2);
  const lists = createRockLists();
  const runs = lists.sort(rocks.all, { eye, planes: [] });
  assert.equal(runs.reduce((sum, { count }) => sum + count, 0), lists.count());
  assert.ok(lists.count() > 0 && lists.count() < rocks.all.length / 4);
  assert.ok(runs.every(({ fineness }) => fineness < ROCK_FINENESS.length));
  const drawn = Array.from({ length: lists.count() }, (_, index) => [...lists.data().subarray(index * 12, index * 12 + 3)] as unknown as Vec3);
  assert.ok(drawn.some((foot) => distanceBetween(foot, rock.foot) < 0.01));
  assert.ok(drawn.every((foot) => dot(foot, eye) / length(eye) > 0));
});

test('mesas and pillars keep their finest shape around the being and are plain from far out in space', () => {
  const lists = createRockLists();
  const isGiant = ({ model }: { readonly model: number }): boolean => TOWERS.includes(rocks.models[model]!.kind);
  const finenessesFrom = (eye: Vec3, within = Infinity): readonly number[] => lists.sort(rocks.all, { eye, planes: [], within }).filter(isGiant).map(({ fineness }) => fineness);
  for (const { up, reach } of towers.slice(0, 40)) {
    const [beside] = ringAround(up, reach + 20);
    const onFoot = finenessesFrom(scale(beside!, surfaceRadius(planet, beside!) + 2), FINEST_WITHIN);
    assert.ok(onFoot.length > 0 && onFoot.every((fineness) => fineness === 0), 'a plain mesa near the being');
    const fromSpace = finenessesFrom(scale(up, PLANET.radius + FARTHEST_ZOOM * DISTANCE_UNIT));
    assert.ok(fromSpace.length > 0 && fromSpace.every((fineness) => fineness > 0), 'a mesa in full detail from space');
  }
});
