/** @central A view is stood at where a body and the camera behind it fit. These tests hold the finder in rooms made up for them, and hold that every place under the plateau has a wish for each of its spots. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { DEEP_PLACES, deepWishes, PLANET, rootSpace, type Room, STANDING_VIEW, standingView, type ViewWish } from '../src/engine/world/index.ts';

const FLOOR = 1000;
const wish: ViewWish = { stands: [0, FLOOR, 0], looks: [0, FLOOR + 4, 40] };
const hall: Room = { floorUnder: (at) => scale(normalize(at), FLOOR), isDry: () => true, isClear: () => true };

test('in an open room one stands at the wish itself, on its floor, and looks at what is to be seen', () => {
  const { at, toward, pitch } = standingView(wish, hall);
  assert.ok(Math.abs(length(at) - FLOOR - STANDING_VIEW.overFloor) < 1e-6);
  assert.ok(distanceBetween(at, wish.stands) < 1);
  assert.ok(toward[2] > 0.99 && Math.abs(dot(toward, normalize(at))) < 1e-6);
  assert.ok(pitch > 0);
});

test('water and rock are stepped aside from', () => {
  const pool = (at: Vec3): boolean => distanceBetween(at, wish.stands) > 4;
  assert.ok(pool(standingView(wish, { ...hall, isDry: pool }).at));
  const isFree = ([x]: Vec3): boolean => x > 2;
  const { at } = standingView(wish, { ...hall, isClear: (from, to) => isFree(from) && isFree(to) });
  assert.ok(isFree(at));
});

test('the floor of another storey is never taken for this one', () => {
  const plateau: Room = { ...hall, floorUnder: (at) => scale(normalize(at), FLOOR + 60) };
  assert.deepEqual(standingView(wish, plateau).at, wish.stands);
});

test('every place under the plateau has spots to go to, each with something to look at', () => {
  const space = rootSpace({ foot: scale(normalize([0.3, 0.8, 0.4]), PLANET.radius), inward: [0.2, 0.1, 1] });
  const wishes = deepWishes(space);
  for (const place of DEEP_PLACES) {
    assert.ok(wishes[place].length > 0, place);
    for (const { stands, looks } of wishes[place]) assert.ok(distanceBetween(stands, looks) > 3 && [...stands, ...looks].every(Number.isFinite), place);
  }
  assert.ok(distanceBetween(wishes['great-cave'][0]!.stands, wishes['great-cave'][1]!.stands) > 50);
});
