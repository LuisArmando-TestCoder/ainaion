/** @central A hotel is touched where it is drawn: places picked all over the walls, mouldings, panels, books and furniture of its rooms lie on the skin of the body that hands meet. Water, leaves and hangings give way and are not asked. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWithin } from '../src/engine/mappings/collision/index.ts';
import type { Vec3 } from '../src/engine/math/index.ts';
import { hotelFlesh, HOTEL_YIELDS } from '../src/engine/mesh/hotel/hotel-flesh.ts';
import { CORNER_FLOATS, meshOfCell } from '../src/engine/mesh/hotel/hotel-mesh.ts';
import { HOTEL_PAINTS } from '../src/engine/world/hotel/hotel-paints.ts';
import { diceOf, HOTELS } from '../src/engine/world/index.ts';
import { type DrawnPlace, missedOn, placesOn } from './support/drawn-places.ts';

const SAMPLE = { places: 400, allowed: 0.035, rooms: 6, air: 300 } as const;
const PAINT_AT = 6;

const roomsOf = ({ cells }: (typeof HOTELS)[number]): readonly string[] => ['outside', ...cells.filter((_, place) => place % Math.ceil(cells.length / SAMPLE.rooms) === 0).map(({ name }) => name)];

for (const hotel of HOTELS) {
  test(`a hand feels ${hotel.name} where it is seen`, () => {
    const [body, roll] = [hotelFlesh(hotel), diceOf(3, 9)];
    const off = roomsOf(hotel).flatMap((name) => {
      const drawn = { mesh: meshOfCell(hotel, name), floats: CORNER_FLOATS, normalAt: 3 };
      const paintOf = ({ corner }: DrawnPlace): string => HOTEL_PAINTS[drawn.mesh[corner * CORNER_FLOATS + PAINT_AT]!]!;
      const places = placesOn(drawn, SAMPLE.places, roll).filter((place) => !HOTEL_YIELDS.has(paintOf(place)));
      const missed = missedOn(drawn, places, body.outside);
      return missed.length > places.length * SAMPLE.allowed ? [`${name}: ${missed.length} of ${places.length}, ${[...new Set(missed.map(paintOf))].join(', ')}`] : [];
    });
    assert.deepEqual(off, []);
  });

  test(`no hand is stopped by the air in the rooms of ${hotel.name}`, () => {
    const [body, roll] = [hotelFlesh(hotel), diceOf(4, 9)];
    for (const { name, low, high } of hotel.cells) {
      const places = Array.from({ length: SAMPLE.air / SAMPLE.rooms }, (): Vec3 => [0, 1, 2].map((axis) => low[axis]! + (high[axis]! - low[axis]!) * roll()) as unknown as Vec3);
      const held = places.filter((at) => isWithin(body, at)).length;
      assert.ok(held < places.length * 0.6, `${name} is ${held} of ${places.length} full`);
    }
  });
}
