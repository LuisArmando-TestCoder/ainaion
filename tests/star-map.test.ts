/** @central The map of space agrees with the skies it is read from: what Terra and Voluna see overhead is where the map puts it, and a place taken from one frame to the other and back is the same place. On the ground only the planet underfoot counts. The ground is the level of the sea, 425 metres from the middle of Terra: at 420, the bare ball, one is five metres down and weighs less. What is left of far bodies is a tide, at most 1.9 percent of the weight on Voluna, because Jupiter must be heavy to lead it round in a day of 24 minutes. Only the flying ship asks for it, and near the ground not even the ship. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { pullOf, strengthAt } from '../src/engine/gravity/pull.ts';
import { TO_BLACK_HOLE } from '../src/engine/world/black-hole.ts';
import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import { VOLUNA_SKY, volunaAt } from '../src/engine/world/planets/voluna.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { TO_SATURN } from '../src/engine/world/saturn.ts';
import { spacePlace } from '../src/engine/world/space/frames.ts';
import { movedTo } from '../src/engine/world/space/star-map.ts';
import { type BodyName, starMapOf } from '../src/game/space.ts';

const voluna = volunaAt(rootSpace({ foot: [0, 430, 0], inward: [0, 0, 1] }));
const map = starMapOf(FIRST_PLANET, voluna);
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

const TIDE_NOBODY_NOTICES = 0.02;
const EVERY_WAY: readonly Vec3[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z]))).filter((way) => way.some((along) => along !== 0)).map(normalize);

test('the ground of either planet, which is its sea and not its bare ball, pulls as its recipe says', () => {
  for (const [frame, { shape, terrain, mechanics }] of [['terra', FIRST_PLANET], ['voluna', voluna]] as const) {
    const { mass } = bodyNamed(frame);
    assert.equal(mass!.radius, shape.radius + terrain.seaLevel);
    assert.ok(Math.abs(strengthAt(mass!, mass!.radius) - mechanics.gravity) < 1e-9, frame);
  }
});

test('nothing far away is felt on the ground of either planet', () => {
  for (const frame of ['terra', 'voluna'] as const) {
    const home = movedTo(bodyNamed(frame).mass!, [0, 0, 0]);
    const weight = strengthAt(home, home.radius);
    for (const way of EVERY_WAY) {
      const ground = scale(way, home.radius);
      const tide = distanceBetween(map.pullAt(spacePlace(frame, ground), 0), pullOf(home, ground));
      assert.ok(tide < TIDE_NOBODY_NOTICES * weight, `${frame}, ${way}: ${tide}`);
    }
  }
});
