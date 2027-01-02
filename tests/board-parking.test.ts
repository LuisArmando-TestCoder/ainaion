/** @central The hoverboard that comes back by itself: patient, round whatever stands between, and parked close to its rider without touching anybody or anything. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rotateByQuaternion } from '../src/engine/math/dual-quaternion.ts';
import { add, distanceBetween, dot, length, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { BOARD_HOMING, driven, type Homing, placeOf } from '../src/engine/physics/board-homing.ts';
import { BOARD_PARKING, parkingSpot, type Rider } from '../src/engine/physics/board-parking.ts';
import type { RideLand } from '../src/engine/physics/hover-ride.ts';
import { createRigidBodies } from '../src/engine/physics/rigid-bodies.ts';
import { frameTurn } from '../src/engine/physics/trick-flight.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const FLOOR = PLANET.radius;
const at = (x: number, y: number, high = 0): Vec3 => [x, y, FLOOR + high];
const RIDER: Rider = { at: at(0, 0), forward: [0, 1, 0], isDown: false };
const BOARD = 0.12;

const landWith = (isIn: (x: number, y: number) => boolean, rises: (x: number, y: number) => number = () => 0): RideLand => {
  const heightAt = (direction: Vec3): number => FLOOR + rises(direction[0] * FLOOR, direction[1] * FLOOR);
  const isSolid = (point: Vec3): boolean => length(point) < heightAt(normalize(point)) || isIn(point[0], point[1]);
  return { gravity: 9.8, heightAt, isSolid, isTrunk: isSolid };
};
const HOUSE = (x: number, y: number): boolean => Math.abs(x) < 4 && y > 3 && y < 6;
const TRUNKS = (x: number, y: number): boolean => Math.hypot(x - Math.round(x / 3) * 3, y - Math.round(y / 3) * 3) < 0.25 && Math.hypot(x, y) > 1;
const LANDS = { 'an open field': landWith(() => false), 'a house in between': landWith(HOUSE), 'a wood': landWith(TRUNKS), 'a slope': landWith(() => false, (x, y) => 0.18 * x + 0.1 * y) };

test('it comes back no faster than somebody runs, through nothing, and parks close by without touching its rider', () => {
  for (const [name, land] of Object.entries(LANDS)) {
    const rider: Rider = { ...RIDER, at: [0, 0, land.heightAt([0, 0, 1])] };
    const rigid = createRigidBodies();
    const start = at(1.5, 11);
    let homing: Homing = { stage: 'waiting', spent: 0, at: { at: [start[0], start[1], land.heightAt(normalize(start)) + 0.34], turn: frameTurn(normalize(start), [0, 1, 0]), size: 1 } };
    let [last, fastest, nearest, seconds, turned] = [placeOf(homing, rigid, rider, land), 0, Infinity, 0, 1];
    for (; seconds < 20 && (seconds === 0 || homing.stage !== 'waiting'); seconds += STEP) {
      homing = driven(homing, rigid, rider, land, STEP);
      const placed = placeOf(homing, rigid, rider, land);
      fastest = Math.max(fastest, distanceBetween(placed.at, last.at) / STEP);
      nearest = Math.min(nearest, distanceBetween(placed.at, add(rider.at, [0, 0, 0.34])));
      if (seconds > 0) turned = Math.min(turned, dot(rotateByQuaternion(placed.turn, [0, 0, 1]), rotateByQuaternion(last.turn, [0, 0, 1])));
      assert.notEqual(homing.stage, 'flying', `in ${name} it flies`);
      assert.ok(!land.isSolid!(placed.at), `in ${name} it goes through something at ${sub(placed.at, rider.at).map((part) => part.toFixed(1)).join(' ')}`);
      last = placed;
    }
    assert.equal(homing.stage, 'waiting', `in ${name} it never parks`);
    assert.ok(fastest < BOARD_HOMING.drives.fastest * 1.5, `in ${name} it comes at ${fastest.toFixed(1)} m/s`);
    assert.ok(nearest > BOARD_PARKING.keepsOff * 0.8, `in ${name} it comes within ${nearest.toFixed(2)} m of its rider`);
    assert.ok(distanceBetween(last.at, rider.at) < 1.5, `in ${name} it parks ${distanceBetween(last.at, rider.at).toFixed(1)} m away`);
    assert.ok(Math.acos(Math.min(1, turned)) < 0.12, `in ${name} it jumps round by ${Math.acos(turned).toFixed(2)}`);
  }
});

test('it parks beside the right foot, and elsewhere where a wall, a step or a slope is in the way', () => {
  const spotOn = (land: RideLand): Vec3 => sub(parkingSpot(at(-5, 0), RIDER, land)!.at, RIDER.at);
  assert.ok(spotOn(landWith(() => false))[0] < -0.5);
  for (const land of [landWith((x) => x < -0.3), landWith(() => false, (x) => (x < -0.3 ? 1 : 0)), landWith(() => false, (x) => Math.max(0, -0.3 - x) * 1.2)]) {
    const spot = spotOn(land);
    assert.ok(spot[0] > -0.3 - BOARD && Math.hypot(spot[0], spot[1]) < 1.3, `it parks at ${spot.map((part) => part.toFixed(2)).join(' ')}`);
  }
  assert.equal(parkingSpot(at(-5, 0), RIDER, landWith(() => true)), null);
});
