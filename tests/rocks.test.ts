import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FARTHEST_ZOOM } from '../src/app/follow-camera.ts';
import { DISTANCE_UNIT } from '../src/engine/camera/index.ts';
import { asSeen, createRockLists, ROCK_INSTANCE_FLOATS } from '../src/engine/gpu/rock-lists.ts';
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { ROCK_SURFACE, rockSurfacePatiently } from '../src/engine/mesh/rock-surface.ts';
import { keptByCourses, levelSeen } from '../src/engine/mappings/geometry/index.ts';
import { ROCK_KINDS } from '../src/engine/world/rock-shapes.ts';
import { ROCK_STONES } from '../src/engine/world/rock-skin.ts';
import { planetGround } from '../src/engine/physics/index.ts';
import { PURE } from '../src/engine/world/ground-kind.ts';
import { biomeAt, buildPlanet, clearingsOf, clearOfGrounds, createForest, createRocks, gardenSites, GARDENS, inPillarField, isBareSand, NO_ROCK, PLANET, ringAround, ROCK_LAND, ROCK_NAMES, outIn, riseIn, rockOutline, rockModels, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';

const planet = buildPlanet(WORLD_SEED);
const isClear = clearOfGrounds(planet);
const rocks = createRocks(planet, isClear);
const apart = (a: Vec3, b: Vec3): number => Math.acos(Math.min(1, dot(a, b))) * PLANET.radius;
const MEADOW = ['boulder', 'pillar', 'bluff'];
const LEVELS = { levels: rocks.skins.map(({ levels }) => levels), laidOf: asSeen };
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
  for (const { up } of towers.filter(({ kind }) => kind === 'bluff').slice(0, 4)) hurried(forest.plantAround(up, 60));
  const trees = forest.plots().flatMap((plot) => plot.trees);
  assert.ok(trees.length > 50);
  for (const tree of trees) assert.ok(!rocks.near(tree.up, 0), 'a tree inside a rock');
});

test('what is seen is what is solid: the being stands on the drawn stone', () => {
  for (const [index, { levels: [finest, next], topAt }] of rocks.skins.entries()) {
    const { kind, top: tall, widest } = rocks.models[index]!;
    const { vertices } = hurried(rockSurfacePatiently(finest!, next));
    const view = new DataView(vertices);
    let checked = 0;
    for (let start = 0; start < vertices.byteLength; start += ROCK_SURFACE.bytes * 23) {
      const [x, y, z] = [0, 4, 8].map((offset) => view.getFloat32(start + offset, true)) as [number, number, number];
      if (Math.hypot(x, z) < 0.01) continue;
      const top = topAt(x * 0.999, z * 0.999);
      assert.ok(top >= y - tall * 0.02, `${kind}: drawn ${y} stood ${top}`);
      checked += 1;
    }
    assert.ok(checked > 10);
    assert.equal(topAt(widest * 1.01, 0), NO_ROCK);
  }
});

test('a layered stone never folds into itself and never grows past the room of its plan', () => {
  for (const [index, { kind, levels: [finest] }] of rocks.skins.entries()) {
    const { widest, variant } = rocks.models[index]!;
    const { pointAt } = rockOutline(kind, variant, WORLD_SEED);
    for (let segment = 0; segment < finest!.around; segment += 8) {
      const column = finest!.columnAt(segment);
      const plainFalls = (ring: number): number => Math.min(0, pointAt(finest!.rings[ring]!, turn)[1] - pointAt(finest!.rings[ring - 1]!, turn)[1]);
      const turn = (segment / finest!.around) * 2 * Math.PI;
      finest!.rings.forEach((_, ring) => {
        assert.ok(outIn(column, ring) <= widest * 1.03, `${kind} ${outIn(column, ring)} over ${widest}`);
        if (ring > 0) assert.ok(riseIn(column, ring) - riseIn(column, ring - 1) >= plainFalls(ring) - 1e-4, kind);
      });
    }
  }
});

test('a level of a stone ends exactly where the next one begins, so nothing jumps', () => {
  for (const { levels } of rocks.skins) levels.slice(0, -1).forEach(({ last }, level) => {
    assert.equal(levels[level + 1]!.first, last);
    const before = levelSeen(levels, last * 0.9999);
    assert.ok(before.level === level && before.stands < 0.01);
    assert.equal(levelSeen(levels, last * 1.0001).stands, 1);
  });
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
  const lists = createRockLists(LEVELS);
  const runs = lists.sort(rocks.all, { eye, planes: [] });
  assert.equal(runs.reduce((sum, { count }) => sum + count, 0), lists.count());
  assert.ok(lists.count() > 0 && lists.count() < rocks.all.length / 4);
  assert.ok(runs.every(({ model, level }) => level < LEVELS.levels[model]!.length));
  const drawn = Array.from({ length: lists.count() }, (_, index) => [...lists.data().subarray(index * ROCK_INSTANCE_FLOATS, index * ROCK_INSTANCE_FLOATS + 3)] as unknown as Vec3);
  assert.ok(drawn.some((foot) => distanceBetween(foot, rock.foot) < 0.01));
  assert.ok(drawn.every((foot) => dot(foot, eye) / length(eye) > 0));
});

test('cliffs are at their finest under the hands of a being and plain from far out in space', () => {
  const lists = createRockLists(LEVELS);
  const levelsFrom = (eye: Vec3, within = Infinity): readonly number[] => lists.sort(rocks.all, { eye, planes: [], within }).filter(({ model }) => TOWERS.includes(rocks.models[model]!.kind)).map(({ level }) => level);
  for (const { up, reach } of towers.slice(0, 40)) {
    const [beside] = ringAround(up, reach + 1);
    const atHand = levelsFrom(scale(beside!, surfaceRadius(planet, beside!) + 2), 2);
    assert.ok(atHand.length > 0 && atHand.every((level) => level === 0), 'a plain cliff at hand');
    const fromSpace = levelsFrom(scale(up, PLANET.radius + FARTHEST_ZOOM * DISTANCE_UNIT));
    assert.ok(fromSpace.length > 0 && fromSpace.every((level) => level > 0), 'a cliff in full detail from space');
  }
});

test('every kind of rock has layers that near corners can carry', () => {
  for (const { kind, levels: [finest] } of rocks.skins) {
    const apart = (2 * Math.PI * ROCK_KINDS[kind].reach) / finest!.around;
    const kept = keptByCourses(ROCK_STONES[kind], apart).layers.filter(({ stands }) => stands > 0);
    assert.ok(kept.length >= 3, `${kind} keeps ${kept.length} layers`);
  }
});
