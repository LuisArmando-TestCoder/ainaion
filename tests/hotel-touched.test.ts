/** @central A hotel is touched where it is drawn: places picked all over the walls, mouldings, panels, books and furniture of its rooms lie on the skin of the body that hands meet. Water, leaves and hangings give way and are not asked, nor is a place that is drawn but lies where no finger reaches. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWithin } from '../src/engine/mappings/collision/index.ts';
import { add, cross, dot, length, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { hotelFlesh, HOTEL_YIELDS } from '../src/engine/mesh/hotel/hotel-flesh.ts';
import { CORNER_FLOATS, meshOfCell } from '../src/engine/mesh/hotel/hotel-mesh.ts';
import { HOTEL_PAINTS } from '../src/engine/world/hotel/hotel-paints.ts';
import { diceOf, HOTELS } from '../src/engine/world/index.ts';

const SAMPLE = { places: 400, off: 0.015, allowed: 0.035, rooms: 6, air: 300 } as const;
const PAINT_AT = 6;
const NORMAL_AT = 3;
const JUST_OFF = 1e-3;

const roomsOf = ({ cells }: (typeof HOTELS)[number]): readonly string[] => ['outside', ...cells.filter((_, place) => place % Math.ceil(cells.length / SAMPLE.rooms) === 0).map(({ name }) => name)];

interface Place {
  readonly at: Vec3;
  readonly facing: Vec3;
  readonly paint: string;
}

const cornerIn = (mesh: Float32Array, corner: number, offset = 0): Vec3 => [...mesh.subarray(corner * CORNER_FLOATS + offset, corner * CORNER_FLOATS + offset + 3)] as unknown as Vec3;

const WAYS: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

function firstMet(mesh: Float32Array, from: Vec3, way: Vec3): { readonly metres: number; readonly isFromBehind: boolean } {
  let [nearest, isFromBehind] = [Infinity, false];
  for (let corner = 0; corner < mesh.length / CORNER_FLOATS; corner += 3) {
    const first = cornerIn(mesh, corner);
    const [one, other, beside] = [sub(cornerIn(mesh, corner + 1), first), sub(cornerIn(mesh, corner + 2), first), sub(from, first)];
    const aside = cross(way, other);
    const turned = dot(one, aside);
    const [along, over, metres] = [dot(beside, aside), dot(way, cross(beside, one)), dot(other, cross(beside, one))].map((each) => each / turned) as [number, number, number];
    if (along >= 0 && over >= 0 && along + over <= 1 && metres > 0 && metres < nearest) [nearest, isFromBehind] = [metres, dot(way, cornerIn(mesh, corner, NORMAL_AT)) > 0];
  }
  return { metres: nearest, isFromBehind };
}

const offFrom = ({ at, facing }: Place, metres: number): Vec3 => add(at, scale(facing, metres));

function isOutOfReach(mesh: Float32Array, place: Place): boolean {
  const ahead = firstMet(mesh, offFrom(place, JUST_OFF), place.facing);
  return ahead.isFromBehind || ahead.metres < SAMPLE.off || WAYS.some((way) => firstMet(mesh, offFrom(place, SAMPLE.off), way).isFromBehind);
}

function placesOn(mesh: Float32Array, roll: () => number): readonly Place[] {
  const cornerAt = (corner: number): Vec3 => cornerIn(mesh, corner);
  const areas: number[] = [];
  for (let corner = 0; corner < mesh.length / CORNER_FLOATS; corner += 3) {
    const [one, other, third] = [cornerAt(corner), cornerAt(corner + 1), cornerAt(corner + 2)];
    areas.push((areas.at(-1) ?? 0) + length(cross(sub(other, one), sub(third, one))));
  }
  const faceAt = (area: number): number => {
    let [low, high] = [0, areas.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (areas[middle]! < area) low = middle + 1;
      else high = middle;
    }
    return low * 3;
  };
  return Array.from({ length: SAMPLE.places }, () => {
    const face = faceAt(roll() * areas.at(-1)!);
    const [one, other] = [roll(), roll()].toSorted((a, b) => a - b) as [number, number];
    return { at: [one, other - one, 1 - other].map((share, corner) => scale(cornerAt(face + corner), share)).reduce(add), facing: cornerIn(mesh, face, NORMAL_AT), paint: HOTEL_PAINTS[mesh[face * CORNER_FLOATS + PAINT_AT]!]! };
  });
}

for (const hotel of HOTELS) {
  test(`a hand feels ${hotel.name} where it is seen`, () => {
    const [body, roll] = [hotelFlesh(hotel), diceOf(3, 9)];
    const off = roomsOf(hotel).flatMap((name) => {
      const mesh = meshOfCell(hotel, name);
      const places = placesOn(mesh, roll).filter(({ paint }) => !HOTEL_YIELDS.has(paint));
      const isMissed = (place: Place): boolean => {
        const free = body.outside(offFrom(place, SAMPLE.off), 1);
        return free <= 0 || free > SAMPLE.off * 2;
      };
      const missed = places.filter((place) => isMissed(place) && !isOutOfReach(mesh, place));
      return missed.length > places.length * SAMPLE.allowed ? [`${name}: ${missed.length} of ${places.length}, ${[...new Set(missed.map(({ paint }) => paint))].join(', ')}`] : [];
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
