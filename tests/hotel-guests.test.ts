/** @central Holds the guests of the hotels: every room, hall and stairway has one, each stays in free air wherever it drifts and whoever pushes past it, gives way to a walker, does not leap, and is reckoned with only while a look can reach it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { doMeet, grown, inBlock } from '../src/engine/world/burrow/index.ts';
import { createHotelGuests, driftOf, guestsOf, HOTELS, madeWay, spotInHotel, standsIn, sweptBy, worldOfHotel } from '../src/engine/world/hotel/index.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { MEDUSA, MEDUSA_FLOCKS, templeVisitors } from '../src/engine/world/index.ts';

const STEP = 1 / 20;
const ROUNDING = 1e-6;
const FASTEST = 2.5;
const EVERY_FEW_SECONDS = Array.from({ length: 400 }, (_, nth) => nth * 7.3);
const guestsByHotel = HOTELS.map((hotel) => ({ hotel, guests: guestsOf(hotel) }));
const space = rootSpace({ foot: [0, 421, 30], inward: [1, 0, 0] });

test('every hall, stairway and room of the hotels has a guest', () => {
  for (const { hotel, guests } of guestsByHotel) for (const { name, kind } of hotel.cells) if (kind !== 'hallway') assert.ok(guests.some(({ cell }) => cell === name), `${hotel.name}: ${name} is empty`);
});

test('the guests of one room are of different kinds', () => {
  for (const { hotel, guests } of guestsByHotel) for (const { name } of hotel.cells) {
    const kinds = guests.filter(({ cell }) => cell === name).map(({ medusa }) => medusa.kind);
    assert.equal(new Set(kinds).size, kinds.length, `${hotel.name}: ${name}`);
  }
});

test('all the medusas there are can be shown', () => {
  assert.ok(MEDUSA_FLOCKS.flat().length + templeVisitors.length + guestsByHotel.flatMap(({ guests }) => guests).length <= MEDUSA.mostShown);
});

test('no guest reaches a wall, a piece of furniture or another guest', () => {
  for (const { hotel, guests } of guestsByHotel) guests.forEach((guest, nth) => {
    const cell = hotel.cellNamed(guest.cell);
    const swept = grown(sweptBy(guest), -ROUNDING);
    assert.ok(inBlock(cell, swept.low) && inBlock(cell, swept.high), `${guest.cell}: a guest leaves its cell`);
    assert.ok(!standsIn(hotel, cell).some((stand) => doMeet(stand, swept)), `${guest.cell}: a guest is in the furniture`);
    assert.ok(!guests.slice(nth + 1).some((other) => other.cell === guest.cell && doMeet(sweptBy(other), swept)), `${guest.cell}: two guests meet`);
  });
});

test('a guest stays in its place, also while it gives way', () => {
  for (const { guests } of guestsByHotel) for (const guest of guests) {
    const middle = driftOf(guest, 0).at;
    const walker: Vec3 = [middle[0], middle[1] - 1.5, middle[2]];
    let aside = { off: [0, 0, 0] as Vec3, pace: [0, 0, 0] as Vec3 };
    for (const life of EVERY_FEW_SECONDS) {
      const { at } = driftOf(guest, life);
      aside = madeWay(guest, aside, at, walker, STEP);
      assert.ok(inBlock(guest.drifts, add(at, aside.off), ROUNDING), `${guest.cell}: a guest was pushed out`);
    }
  }
});

test('only the guests a look can reach are present, and none of them leaps', () => {
  const [hotel] = HOTELS;
  const frame = hotel!.frameIn(space);
  const inHall = worldOfHotel(frame, [4, 1.7, 0]);
  const guests = createHotelGuests(space, 0);
  guests.step(inHall, inHall, STEP);
  const poses = guests.poses(1);
  const cells = guestsByHotel.flatMap(({ guests: each }) => each.map(({ cell }) => cell));
  poses.slice(0, guestsByHotel[0]!.guests.length).forEach(({ at, presence }, nth) => {
    assert.ok(inBlock(hotel!.cellNamed(cells[nth]!), spotInHotel(frame, at)), `${cells[nth]}: a guest is somewhere else`);
    if (cells[nth] === 'hall') assert.equal(presence, 1);
  });
  assert.ok(poses.filter(({ presence }) => presence! > 0).length < poses.length / 3);
  let before = poses;
  for (let life = 2 * STEP; life < 20; life += STEP) {
    guests.step(inHall, inHall, life);
    const now = guests.poses(1);
    now.forEach(({ at }, nth) => assert.ok(distanceBetween(at, before[nth]!.at) < FASTEST * STEP, `${cells[nth]} leapt`));
    before = now;
  }
  const farAway = add(inHall, [0, 5000, 0]);
  guests.step(farAway, farAway, 20 + STEP);
  assert.ok(guests.poses(1).every(({ presence }) => presence === 0));
});
