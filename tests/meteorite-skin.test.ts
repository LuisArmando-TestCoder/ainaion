/** @central Holds the body of a meteorite to its drawn shape: every place the shader gives its skin lies as far from the middle as the body says, whatever way the rock has tumbled. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { asRoomFor, firstStruck } from '../src/engine/physics/index.ts';
import { diceOf, farRock, farRockAt, rockReach, rockShape, spun, tumblingAt } from '../src/engine/world/index.ts';

const MOST_OFF = 1e-6;
const roll = diceOf(5, 1);
const anyWay = (): Vec3 => normalize([roll() - 0.5, roll() - 0.5, roll() - 0.5]);

for (const number of [3, 150, 2000, 7777]) {
  const rock = farRock(number);

  test(`the skin of meteorite ${number} is where it is drawn`, () => {
    for (const seconds of [0, 500, 90_000]) {
      const { salt, stretch, axis, angle, size } = tumblingAt(rock, seconds);
      for (let nth = 0; nth < 40; nth++) {
        const way = anyWay();
        const [x, y, z] = scale(way, rockShape(way, salt) * size);
        const drawn = spun([x * stretch[0], y * stretch[1], z * stretch[2]], axis, angle);
        assert.ok(Math.abs(rockReach(rock, seconds, drawn) - Math.hypot(...drawn)) < MOST_OFF * rock.radius);
      }
    }
  });

  test(`a ship and a bolt meet meteorite ${number} at its skin`, () => {
    const followed = { rock, at: farRockAt(rock, 0), seconds: 0 };
    const way = anyWay();
    const reach = rockReach(rock, 0, way);
    const ship = add(followed.at, scale(way, reach * 3));
    const room = asRoomFor(ship)(followed);
    assert.ok(Math.abs(distanceBetween(ship, room.from) - room.radius - reach * 2) < 1e-3);
    assert.equal(firstStruck(ship, followed.at, [followed]), followed);
  });
}
