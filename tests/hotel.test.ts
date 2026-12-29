/** @central Holds the hotel in the wall of the rift: its rooms do not overlap, every one can be walked to from the root path, no rock stands in it, a door hides what is behind it, and what is drawn is what a look can reach, no less and hardly more. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aheadPlane, type Plane, sidePlanes } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { length, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { columnsOf, prism, rectangle } from '../src/engine/world/bridges/index.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';
import { type Block, type Cell, type Doorway, FRONT_FURNISHED, FRONT_SHEETS, HOTEL, HOTEL_BALL, HOTEL_CELLS, HOTEL_DOORWAYS, HOTEL_FURNITURE, HOTEL_SHELL, HOTEL_SOLIDS, hotelFrame, type HotelSpot, inBlock, OUTSIDE, openness, riftSpotOf, seenInHotel, spotInHotel, worldOfHotel } from '../src/engine/world/hotel/index.ts';

const STEP_UP = 0.45;
const HEAD = 1.75;
const SUNK_IN_WALL = 0.05;
const AT_A_DOOR = 0.5;
const BENT_AT_MOST = 0.15;
const { stone } = shapeRoots();
const columns = columnsOf(HOTEL_SOLIDS.map(({ low, high }) => prism({ at: [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2], plan: rectangle((high[0] - low[0]) / 2, (high[2] - low[2]) / 2), tall: high[1] - low[1], stone: 'ashlar', seen: 'whole' })));

function standsAt(ahead: number, aside: number, from: number): number | undefined {
  const spans = columns.spansAt(ahead, aside);
  let ground = ahead < 0 ? from + STEP_UP : -Infinity;
  while (ground > from - 1.2 && stone(...riftSpotOf([ahead, ground, aside])) <= 0) ground -= 0.05;
  const built = spans.findLast(({ low }) => low < from + STEP_UP)?.top ?? -Infinity;
  const top = Math.max(built, ground);
  const roof = spans.find(({ low }) => low > top + 0.05)?.low ?? Infinity;
  return top > from + STEP_UP || top < from - 1.2 || roof - top < HEAD ? undefined : top;
}

const doMeet = (one: Block, other: Block): boolean => [0, 1, 2].every((axis) => one.low[axis]! < other.high[axis]! - 1e-6 && other.low[axis]! < one.high[axis]! - 1e-6);

test('no two rooms of the hotel share a place, and every doorway touches both of its rooms', () => {
  HOTEL_CELLS.forEach((cell, nth) => HOTEL_CELLS.slice(nth + 1).forEach((other) => assert.ok(!doMeet(cell, other), `${cell.name} and ${other.name}`)));
  for (const doorway of HOTEL_DOORWAYS) for (const name of [doorway.from, doorway.to]) {
    if (name === OUTSIDE) assert.equal(doorway.low[0], 0);
    else assert.ok(inBlock(HOTEL_CELLS.find((cell) => cell.name === name)!, doorway.low, HOTEL.front + 1e-6), `${doorway.from} to ${doorway.to}`);
  }
});

test('no rock of the rift stands in the hotel', () => {
  for (const { name, low, high } of HOTEL_CELLS) for (let ahead = low[0]; ahead <= high[0]; ahead += 0.7) for (let up = low[1]; up <= high[1]; up += 0.7) for (let aside = low[2]; aside <= high[2]; aside += 0.7) assert.ok(stone(...riftSpotOf([ahead, up, aside])) < 0, name);
});

test('every room of the hotel can be walked to from the root path outside', () => {
  const step = 0.2;
  const start: HotelSpot = [-5, 3.2, 14];
  const seen = new Set<string>();
  const reached = new Set<string>();
  const queue: HotelSpot[] = [start];
  const keyOf = ([ahead, up, aside]: HotelSpot): string => `${Math.round(ahead / step)},${Math.round(up / 1.5)},${Math.round(aside / step)}`;
  while (queue.length > 0) {
    const [ahead, up, aside] = queue.pop()!;
    for (const [x, z] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const top = standsAt(ahead + x, aside + z, up);
      if (top === undefined || Math.abs(aside + z) > 15 || ahead + x < -9) continue;
      const next: HotelSpot = [ahead + x, top, aside + z];
      const key = keyOf(next);
      if (seen.has(key)) continue;
      seen.add(key);
      HOTEL_CELLS.filter((cell) => inBlock(cell, next, 0.01)).forEach(({ name }) => reached.add(name));
      queue.push(next);
    }
  }
  assert.deepEqual(HOTEL_CELLS.map(({ name }) => name).filter((name) => !reached.has(name)), []);
});

const wide = 0.9;
const viewFrom = (eye: HotelSpot, way: Vec3): readonly Plane[] => {
  const view = multiply(perspectiveReversedInfinite(wide, 1.6, 0.05), lookAt(eye, [eye[0] + way[0], eye[1] + way[1], eye[2] + way[2]], [0, 1, 0]));
  return [...sidePlanes(view), aheadPlane(view)];
};

const WALLS = HOTEL_SHELL.filter(({ isSoft }) => !isSoft);
const metresThrough = ({ low, high }: Block, eye: HotelSpot, way: Vec3): readonly [enters: number, leaves: number] => [0, 1, 2].reduce<readonly [number, number]>(([enters, leaves], axis) => {
  const [one, other] = [(low[axis]! - eye[axis]!) / way[axis]!, (high[axis]! - eye[axis]!) / way[axis]!];
  return [Math.max(enters, Math.min(one, other)), Math.min(leaves, Math.max(one, other))];
}, [0, Infinity]);

function cellsMet(eye: HotelSpot, planes: readonly Plane[], shut: readonly Doorway[], dice: () => number): Set<string> {
  const met = new Set<string>();
  for (let ray = 0; ray < 260; ray++) {
    const way = normalize([dice() - 0.5, (dice() - 0.5) * 0.8, dice() - 0.5]);
    if (!planes.every(([x, y, z]) => x * way[0] + y * way[1] + z * way[2] > 0)) continue;
    const stopped = Math.min(...[...WALLS, ...shut].map((wall) => metresThrough(wall, eye, way)).filter(([enters, leaves]) => enters < leaves).map(([enters]) => enters));
    HOTEL_CELLS.filter((cell) => {
      const [enters, leaves] = metresThrough(cell, eye, way);
      return enters < Math.min(leaves, stopped) - 1e-3;
    }).forEach(({ name }) => met.add(name));
  }
  return met;
}

const eyesIn = (cell: Cell, dice: () => number): HotelSpot => [0, 1, 2].map((axis) => cell.low[axis]! + (0.15 + 0.7 * dice()) * (cell.high[axis]! - cell.low[axis]!)) as unknown as HotelSpot;

test('a room somebody can see is never missing, whatever doors stand open', () => {
  const dice = diceOf(41, 7);
  for (const cell of HOTEL_CELLS) for (let look = 0; look < 3; look++) {
    const eye = eyesIn(cell, dice);
    const planes = viewFrom(eye, normalize([dice() - 0.5, (dice() - 0.5) * 0.5, dice() - 0.5]));
    const shut = HOTEL_DOORWAYS.filter(({ closes }) => closes === 'door' && dice() < 0.4);
    const { cells } = seenInHotel(eye, planes, (doorway) => !shut.includes(doorway));
    for (const name of cellsMet(eye, planes, shut, dice)) assert.ok(cells.has(name), `${name} is missing from ${cell.name}`);
  }
});

test('from far away no room of the hotel is made, and a shut door hides what is behind it', () => {
  const far: HotelSpot = [-40, 3, 4];
  assert.deepEqual([...seenInHotel(far, viewFrom(far, [1, 0, 0]), (doorway) => openness(doorway, [far]) > 0).cells], [OUTSIDE]);
  const room = HOTEL_CELLS.find(({ name }) => name === 'room 23')!;
  const inside: HotelSpot = [1, room.low[1] + 1.6, (room.low[2] + room.high[2]) / 2];
  assert.deepEqual([...seenInHotel(inside, viewFrom(inside, [1, 0, 0]), (doorway) => openness(doorway, [inside]) > 0).cells], ['room 23']);
});

test('only a few rooms are ever drawn at once by somebody walking through the hotel', () => {
  const dice = diceOf(43, 7);
  const counts = HOTEL_CELLS.flatMap((cell) => [0, 1, 2, 3].map((turn) => {
    const eye = eyesIn(cell, dice);
    return seenInHotel(eye, viewFrom(eye, [Math.cos(turn * 1.57), 0, Math.sin(turn * 1.57)]), (doorway) => openness(doorway, [eye]) > 0).cells.size;
  }));
  assert.ok(Math.max(...counts) <= 9, `${Math.max(...counts)} at once`);
});

test('no two pieces of furniture stand in one another, and each stands within the walls of its room', () => {
  for (const cell of HOTEL_CELLS) {
    const { stands } = HOTEL_FURNITURE.get(cell.name)!;
    assert.ok(stands.length > 0, `${cell.name} is empty`);
    stands.forEach((one, nth) => {
      stands.slice(nth + 1).forEach((other) => assert.ok(!doMeet(one, other), `${cell.name}: ${one.name} at ${one.low} and ${other.name} at ${other.low}`));
      for (const corner of [one.low, one.high]) assert.ok(inBlock(cell, corner, SUNK_IN_WALL), `${cell.name}: ${one.name} leaves the room at ${corner}`);
    });
  }
});

test('no piece of furniture stands in the way of a door', () => {
  for (const { from, to, low, high, closes, through } of HOTEL_DOORWAYS) {
    if (closes === 'glass') continue;
    const [ahead, aside] = through === 0 ? [AT_A_DOOR, AT_A_DOOR * 0.2] : [AT_A_DOOR * 0.2, AT_A_DOOR];
    const way: Block = { low: [low[0] - ahead, low[1], low[2] - aside], high: [high[0] + ahead, low[1] + HEAD, high[2] + aside] };
    for (const name of [from, to]) for (const stand of HOTEL_FURNITURE.get(name)?.stands ?? []) assert.ok(!doMeet(way, stand), `${stand.name} blocks ${from} to ${to}`);
  }
});

test('nobody walks through a piece that reaches from the floor to the knee', () => {
  for (const { name, low } of HOTEL_CELLS) for (const stand of HOTEL_FURNITURE.get(name)!.stands) {
    if (stand.low[1] > low[1] + 0.05 || stand.high[1] < low[1] + 0.45) continue;
    assert.ok(HOTEL_SOLIDS.some((solid) => !HOTEL_SHELL.includes(solid) && doMeet(solid, stand)), `${name}: ${stand.name} at ${stand.low}`);
  }
});

test('what lies loose in a room is flat', () => {
  for (const [name, { blocks, stands }] of HOTEL_FURNITURE) for (const one of blocks) assert.ok(one.high[1] - one.low[1] < 0.02 || stands.some((stand) => doMeet(stand, one)), `${name}: ${one.paint} at ${one.low}`);
});

test('the ball that decides whether the hotel is in the picture holds all of it', () => {
  const corners = [
    ...[...HOTEL_SHELL, ...FRONT_FURNISHED.blocks].flatMap(({ low, high }) => [low, high].flatMap(([ahead]) => [low, high].flatMap(([, up]) => [low, high].map(([, , aside]): HotelSpot => [ahead, up, aside])))),
    ...FRONT_SHEETS.flatMap(({ corners: ends }) => ends),
    ...FRONT_FURNISHED.turned.flatMap(({ at, outline }) => outline.flatMap(([wide, up]) => [-wide, wide].flatMap((out): readonly HotelSpot[] => [[at[0] + out, at[1] + up, at[2]], [at[0], at[1] + up, at[2] + out]]))),
  ];
  const farthest = Math.max(...corners.map((corner) => length(sub(corner, HOTEL_BALL.centre))));
  assert.ok(farthest <= HOTEL_BALL.radius && farthest > HOTEL_BALL.radius * 0.9, `${farthest} m`);
});

test('a spot of the hotel goes out to the world and back unchanged, and lies where the rift has it', () => {
  const space = rootSpace({ foot: [0, 421, 30], inward: [1, 0, 0] });
  const place = hotelFrame(space);
  for (const spot of [[4, 5.8, 0], [-6, 0, -11], [12, 13, 3]] as const) {
    const world = worldOfHotel(place, spot);
    assert.ok(length(sub(spotInHotel(place, world), spot)) < 1e-6);
    assert.ok(length(sub(world, space.worldOf(riftSpotOf(spot)))) < BENT_AT_MOST, `${spot}`);
  }
});
