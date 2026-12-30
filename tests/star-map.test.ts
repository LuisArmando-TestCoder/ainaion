/** @central The map of space agrees with the skies it is read from: what Terra and Voluna see overhead is where the map puts it, and a place taken from one frame to the other and back is the same place. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { TO_BLACK_HOLE } from '../src/engine/world/black-hole.ts';
import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import { VOLUNA_SKY, volunaAt } from '../src/engine/world/planets/voluna.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { TO_SATURN } from '../src/engine/world/saturn.ts';
import { spacePlace } from '../src/engine/world/space/frames.ts';
import { type BodyName, createStarMap } from '../src/engine/world/space/star-map.ts';

const voluna = volunaAt(rootSpace({ foot: [0, 430, 0], inward: [0, 0, 1] }));
const map = createStarMap(FIRST_PLANET, voluna);
const bodyNamed = (name: BodyName) => map.bodiesAt(0).find((body) => body.name === name)!;
const isToward = (from: Vec3, to: Vec3, way: Vec3): boolean => dot(normalize(sub(to, from)), normalize(way)) > 1 - 1e-9;

test('every body stands where the skies of both planets show it', () => {
  const [terra, home] = [bodyNamed('terra').at, bodyNamed('voluna').at];
  assert.ok(isToward(terra, bodyNamed('saturn').at, TO_SATURN));
  assert.ok(isToward(terra, bodyNamed('black hole').at, TO_BLACK_HOLE));
  assert.ok(isToward(home, bodyNamed('black hole').at, voluna.sky!.hole.toward));
  assert.ok(isToward(home, bodyNamed('jupiter').at, voluna.sky!.globe.toward));
  const { at, radius } = bodyNamed('jupiter');
  assert.ok(Math.abs(radius / distanceBetween(at, home) - VOLUNA_SKY.globe.reach) < 1e-6);
});

test('a place keeps its millimetres on the way to the other frame and back', () => {
  const start = spacePlace('terra', [12.345, -420.001, 77.7]);
  const back = map.seenIn(map.seenIn(start, 'voluna'), 'terra');
  assert.ok(distanceBetween(back.at, start.at) < 1e-5);
  assert.ok(map.metresBetween(start, spacePlace('voluna', [0, 0, 0])) > 3e9);
});

test('nothing far away is felt on the ground of either planet', () => {
  for (const [frame, radius] of [['terra', 420], ['voluna', 4767]] as const) {
    const pull = map.pullAt(spacePlace(frame, [0, radius, 0]), 0);
    assert.ok(Math.abs(Math.hypot(...pull) - 9.8) < 0.05, `${frame}: ${pull}`);
  }
});
