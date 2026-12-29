/** @central The flying lens of the telescope stays where it is left, comes home only when it is called, goes back through the doorway it came by and never enters anything solid; its telescope stands on a desk, and its lens is let go in the open air. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldOfViewAt, flashAt, TELESCOPE_PLAY, tubeAt } from '../src/app/telescope-play.ts';
import { distanceBetween, dot, length, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { createFlyingLens, FLYING_LENS, type LensAir, LENS_LEFT_ALONE, type LensHands, paceAt } from '../src/engine/physics/index.ts';
import { DESK_TELESCOPE, HOTELS, isInHotel, spotInHotel, telescopeOfHotel } from '../src/engine/world/hotel/index.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';

const TICK = 1 / 60;
const LAND = 1000;
const cradle = { at: [0, LAND + 5, 0] as Vec3, looks: [1, 0, 0] as Vec3 };
const openAir: LensAir = { clearShare: () => 1, groundUnder: () => LAND, passageOver: () => null };
const ahead: LensHands = { ...LENS_LEFT_ALONE, ahead: 1 };
const WALL = 20;
const walled: LensAir = { ...openAir, clearShare: ([from], [to]) => (to <= WALL ? 1 : Math.max(0, (WALL - from) / (to - from))) };

const flown = (air: LensAir, hands: LensHands, seconds: number) => {
  const lens = createFlyingLens(cradle, air);
  lens.launch();
  for (let passed = 0; passed < seconds; passed += TICK) lens.step(hands, TICK);
  return lens;
};

test('a lens that nobody holds stays where it is', () => {
  const lens = flown(openAir, ahead, 5);
  for (let passed = 0; passed < 10; passed += TICK) lens.step(LENS_LEFT_ALONE, TICK);
  const left = lens.at();
  for (let passed = 0; passed < 60; passed += TICK) lens.step(LENS_LEFT_ALONE, TICK);
  assert.equal(distanceBetween(left, lens.at()), 0);
  assert.equal(lens.stage(), 'out');
  assert.ok(distanceBetween(left, cradle.at) > 20);
});

test('a lens comes home when it is called, and only then', () => {
  const lens = flown(openAir, ahead, 5);
  lens.recall();
  assert.equal(lens.stage(), 'homing');
  for (let passed = 0; passed < FLYING_LENS.home.seconds * 2; passed += TICK) lens.step(LENS_LEFT_ALONE, TICK);
  assert.equal(lens.stage(), 'docked');
  assert.deepEqual(lens.at(), cradle.at);
});

test('a lens never enters a wall', () => {
  const lens = createFlyingLens(cradle, walled);
  lens.launch();
  for (let passed = 0; passed < 12; passed += TICK) {
    lens.step(ahead, TICK);
    assert.ok(lens.at()[0] <= WALL + 1e-6, `${lens.at()[0]}`);
  }
});

test('a lens keeps off the ground however steeply it dives', () => {
  const lens = flown(openAir, { ...ahead, lift: -1 }, 10);
  assert.ok(length(lens.at()) >= LAND + FLYING_LENS.room - 1e-6);
});

test('a lens that is kept and taken up again is where it was', () => {
  const lens = flown(openAir, ahead, 5);
  const again = createFlyingLens(cradle, openAir);
  again.resume(lens.record()!);
  assert.deepEqual(again.at(), lens.at());
  assert.equal(again.stage(), 'out');
});

test('the higher a lens flies the faster it goes, up to a limit', () => {
  assert.ok(paceAt(500, false) > paceAt(5, false));
  assert.equal(paceAt(1e9, true), FLYING_LENS.fastest);
});

test('the eyes are swapped while the tube is closed, and it is open before and after', () => {
  assert.equal(tubeAt(0), 0);
  assert.equal(tubeAt(0.5), 1);
  assert.equal(tubeAt(1), 0);
  assert.equal(flashAt(0.5), 1);
  assert.ok(Math.abs(fieldOfViewAt(0) * TELESCOPE_PLAY.magnifies - TELESCOPE_PLAY.widest) < 1e-9);
});

test('the telescope stands on its desk, and its lens is let go in the open air before a window', () => {
  const space = rootSpace({ foot: [0, 421, 30], inward: [1, 0, 0] });
  const site = telescopeOfHotel(space)!;
  const hotel = HOTELS.find(({ furniture }) => [...furniture.values()].some(({ stands }) => stands.some(({ name }) => name === 'telescope')))!;
  const stands = [...hotel.furniture.values()].flatMap((furniture) => furniture.stands);
  const telescope = stands.find(({ name }) => name === 'telescope')!;
  const middle = (telescope.low[2] + telescope.high[2]) / 2;
  assert.ok(stands.some(({ name, low, high }) => name === 'table' && Math.abs(high[1] - telescope.low[1]) < 0.05 && low[2] < middle && middle < high[2]));
  const lens = hotel.inRift(spotInHotel(hotel.frameIn(space), site.lens));
  assert.ok(!isInHotel(lens));
  assert.ok(shapeRoots().stone(...lens) < -FLYING_LENS.room);
  assert.ok(Math.abs(length(site.looks) - 1) < 1e-9 && Math.abs(dot(site.looks, normalize(site.eyepiece))) < 0.1);
  assert.ok(DESK_TELESCOPE.long < 1);
});
