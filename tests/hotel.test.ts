/** @central Holds the hotel in the wall of the rift: its rooms do not overlap, every one can be walked to from the root path, lies wholly in the rock and looks like no other, its windows look out into the open, a door hides what is behind it, and what is drawn is what a look can reach, no less and hardly more. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aheadPlane, type Plane, sidePlanes } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { length, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { columnsOf, prism, rectangle } from '../src/engine/world/bridges/index.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { bareWall } from '../src/engine/world/roots/bare-wall.ts';
import { HOTEL_MOUTH } from '../src/engine/world/hotel/hotel-mouth.ts';
import { villagePlaces, villageShare } from '../src/engine/world/roots/wall-villages.ts';
import { ROOT_SPACE, rootSpace } from '../src/engine/world/roots/root-space.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';
import { type Block, type Cell, doMeet, type Doorway, grown, inBlock, OUTSIDE } from '../src/engine/world/burrow/index.ts';
import { type Hotel, HOTELS, type HotelSpot, openness, spotInHotel, worldOfHotel } from '../src/engine/world/hotel/index.ts';

const STEP_UP = 0.45;
const HEAD = 1.75;
const SUNK_IN_WALL = 0.05;
const AT_A_DOOR = 0.5;
const LAID_WITHIN = 0.02;
const BY_THE_MOUTH = 6;
const CLEAR_BEFORE_WINDOWS = 5;
const MEETS = 1e-6;
const { stone } = shapeRoots();
const inEveryHotel = (check: (hotel: Hotel) => void) => (): void => HOTELS.forEach(check);

function standingIn({ solids, holds, inRift }: Hotel): (ahead: number, aside: number, from: number) => number | undefined {
  const columns = columnsOf(solids.map(({ low, high }) => prism({ at: [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2], plan: rectangle((high[0] - low[0]) / 2, (high[2] - low[2]) / 2), tall: high[1] - low[1], stone: 'ashlar', seen: 'whole' })));
  return (ahead, aside, from) => {
    const spans = columns.spansAt(ahead, aside);
    let ground = !holds([ahead, from + 0.3, aside]) ? from + STEP_UP : -Infinity;
    while (ground > from - 1.2 && stone(...inRift([ahead, ground, aside])) <= 0) ground -= 0.05;
    const built = spans.findLast(({ low }) => low < from + STEP_UP)?.top ?? -Infinity;
    const top = Math.max(built, ground);
    const roof = spans.find(({ low }) => low > top + 0.05)?.low ?? Infinity;
    return top > from + STEP_UP || top < from - 1.2 || roof - top < HEAD ? undefined : top;
  };
}

test('no two rooms of the hotel share a place, and every doorway touches both of its rooms', inEveryHotel((hotel) => {
  const { cells, doorways, cellNamed } = hotel;
  cells.forEach((cell, nth) => cells.slice(nth + 1).forEach((other) => assert.ok(!doMeet(cell, other), `${cell.name} and ${other.name}`)));
  for (const doorway of doorways) for (const name of [doorway.from, doorway.to]) {
    if (name === OUTSIDE) assert.equal(doorway.closes === 'glass' || doorway.low[0] === 0, true);
    else assert.ok(doMeet(grown(cellNamed(name), MEETS * 10), doorway), `${doorway.from} to ${doorway.to}`);
  }
}));

test('the hotel lies wholly in the rock of the rift, so nothing of it shows but its windows and its door', inEveryHotel((hotel) => {
  const { cells, recipe, inRift } = hotel;
  const { wall } = recipe;
  for (const { name, low, high } of cells) for (let ahead = low[0] - wall; ahead <= high[0] + wall; ahead += 0.8) for (let up = low[1] - wall; up <= high[1] + wall; up += 0.8) for (let aside = low[2] - wall; aside <= high[2] + wall; aside += 0.8) {
    const isByTheGate = name === 'hall' && ahead < 1.2;
    assert.ok(isByTheGate || stone(...inRift([ahead, up, aside])) > 0, `${name} is bared at ${[ahead, up, aside].map((metres) => metres.toFixed(1)).join()}`);
  }
}));

test('the hotel leaves the wall of the rift as it is, except at its mouth', inEveryHotel((hotel) => {
  const { recipe, inRift } = hotel;
  const { along, levels, storey } = recipe;
  for (let up = levels[0] * storey; up <= (levels[1] + 1) * storey; up += 1.5) for (let aside = along[0]; aside <= along[1]; aside += 1.5) for (let ahead = -8; ahead <= 14; ahead += 1) {
    const spot = inRift([ahead, up, aside]);
    const isAtTheMouth = Math.abs(aside) < BY_THE_MOUTH && up < BY_THE_MOUTH + HOTEL_MOUTH.tall;
    assert.ok(isAtTheMouth || bareWall(...spot) < 1 || stone(...spot) > 0, `the wall is cut open at ${[ahead, up, aside].join()}`);
  }
}));

test('no room looks like another', inEveryHotel((hotel) => {
  const { cells, furniture, wearOf } = hotel;
  const rooms = cells.filter(({ kind }) => kind === 'room');
  const looks = rooms.map((room) => {
    const { silk, cloth, wood, stone: laid, floor, wall, ceiling } = wearOf(room);
    return { colours: [...silk, ...cloth, ...wood, ...laid], paints: [floor, wall, ceiling].join(), pieces: [...new Set(furniture.get(room.name)!.stands.map(({ name }) => name))].sort().join() };
  });
  looks.forEach((one, nth) => looks.slice(nth + 1).forEach((other, after) => {
    const names = `${rooms[nth]!.name} and ${rooms[nth + 1 + after]!.name}`;
    assert.notEqual(one.pieces, other.pieces, names);
    assert.ok(Math.hypot(...one.colours.map((share, at) => share - other.colours[at]!)) > 0.08, `${names} wear the same colours`);
  }));
  assert.ok(hotel.site.picture || rooms.length >= 12, `${rooms.length} rooms`);
}));

test('every window looks out into the open, and nothing stands before it in its room', inEveryHotel((hotel) => {
  const { windows, recipe, furniture, inRift, cellNamed } = hotel;
  const { half, tall } = recipe.window;
  for (const { cell, at: [ahead, up, aside] } of windows) {
    for (let metres = 0.6; metres < CLEAR_BEFORE_WINDOWS; metres += 0.4) assert.ok(stone(...inRift([ahead - metres, up + tall / 2, aside])) < 0, `${cell}: stone ${metres.toFixed(1)} m before its window`);
    const { low } = cellNamed(cell);
    const view: Block = { low: [low[0], up + 0.3, aside - half * 0.6], high: [low[0] + 0.5, up + tall * 0.8, aside + half * 0.6] };
    for (const stand of furniture.get(cell)!.stands) assert.ok(!doMeet(view, stand), `${stand.name} hides the window of ${cell}`);
  }
}));

test('every room of the hotel can be walked to from the root path outside', inEveryHotel((hotel) => {
  const { cells, holds } = hotel;
  const standsAt = standingIn(hotel);
  const step = 0.2;
  const start: HotelSpot = [-6.6, 0.3, 0];
  const seen = new Set<string>();
  const reached = new Set<string>();
  const queue: HotelSpot[] = [start];
  const keyOf = ([ahead, up, aside]: HotelSpot): string => `${Math.round(ahead / step)},${Math.round(up / 1.5)},${Math.round(aside / step)}`;
  while (queue.length > 0) {
    const [ahead, up, aside] = queue.pop()!;
    for (const [x, z] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const top = standsAt(ahead + x, aside + z, up);
      if (top === undefined || (!holds([ahead + x, top + 0.3, aside + z]) && (ahead + x < -7 || ahead + x > 0.5 || Math.abs(aside + z) > 3))) continue;
      const next: HotelSpot = [ahead + x, top, aside + z];
      const key = keyOf(next);
      if (seen.has(key)) continue;
      seen.add(key);
      cells.filter((cell) => inBlock(cell, next, 0.01)).forEach(({ name }) => reached.add(name));
      queue.push(next);
    }
  }
  assert.deepEqual(cells.map(({ name }) => name).filter((name) => !reached.has(name)), []);
}));

const wide = 0.9;
const viewFrom = (eye: HotelSpot, way: Vec3): readonly Plane[] => {
  const view = multiply(perspectiveReversedInfinite(wide, 1.6, 0.05), lookAt(eye, [eye[0] + way[0], eye[1] + way[1], eye[2] + way[2]], [0, 1, 0]));
  return [...sidePlanes(view), aheadPlane(view)];
};

const metresThrough = ({ low, high }: Block, eye: HotelSpot, way: Vec3): readonly [enters: number, leaves: number] => [0, 1, 2].reduce<readonly [number, number]>(([enters, leaves], axis) => {
  const [one, other] = [(low[axis]! - eye[axis]!) / way[axis]!, (high[axis]! - eye[axis]!) / way[axis]!];
  return [Math.max(enters, Math.min(one, other)), Math.min(leaves, Math.max(one, other))];
}, [0, Infinity]);

function cellsMet({ cells, walls }: Hotel, eye: HotelSpot, planes: readonly Plane[], shut: readonly Doorway[], dice: () => number): Set<string> {
  const met = new Set<string>();
  for (let ray = 0; ray < 260; ray++) {
    const way = normalize([dice() - 0.5, (dice() - 0.5) * 0.8, dice() - 0.5]);
    if (!planes.every(([x, y, z]) => x * way[0] + y * way[1] + z * way[2] > 0)) continue;
    const stopped = Math.min(...[...walls, ...shut].map((wall) => metresThrough(wall, eye, way)).filter(([enters, leaves]) => enters < leaves).map(([enters]) => enters));
    cells.filter((cell) => {
      const [enters, leaves] = metresThrough(cell, eye, way);
      return enters < Math.min(leaves, stopped) - 1e-3;
    }).forEach(({ name }) => met.add(name));
  }
  return met;
}

const eyesIn = (cell: Cell, dice: () => number): HotelSpot => [0, 1, 2].map((axis) => cell.low[axis]! + (0.15 + 0.7 * dice()) * (cell.high[axis]! - cell.low[axis]!)) as unknown as HotelSpot;

test('a room somebody can see is never missing, whatever doors stand open', inEveryHotel((hotel) => {
  const { cells, doorways, seenFrom } = hotel;
  const dice = diceOf(41, 7);
  for (const cell of cells) for (let look = 0; look < 3; look++) {
    const eye = eyesIn(cell, dice);
    const planes = viewFrom(eye, normalize([dice() - 0.5, (dice() - 0.5) * 0.5, dice() - 0.5]));
    const shut = doorways.filter(({ closes }) => closes === 'door' && dice() < 0.4);
    const { cells: shown } = seenFrom(eye, planes, (doorway) => !shut.includes(doorway));
    for (const name of cellsMet(hotel, eye, planes, shut, dice)) assert.ok(shown.has(name), `${name} is missing from ${cell.name}`);
  }
}));

test('every window shows from outside the very room it belongs to, and no other', inEveryHotel((hotel) => {
  const { windows, recipe, seenFrom } = hotel;
  const { tall } = recipe.window;
  for (const { cell, at: [ahead, up, aside] } of windows) {
    const eye: HotelSpot = [ahead - 3, up + tall / 2, aside];
    const narrow = viewFrom(eye, [1, 0, 0]);
    const { cells: shown } = seenFrom(eye, narrow, (doorway) => openness(doorway, [eye]) > 0);
    assert.ok(shown.has(cell), `the window of ${cell} shows no room`);
  }
}));

test('from outside only rooms with a window can be seen while the door is shut, and none from behind', inEveryHotel((hotel) => {
  const { windows, seenFrom } = hotel;
  const lit = new Set([OUTSIDE, ...windows.map(({ cell }) => cell)]);
  const isOpenFrom = (eye: HotelSpot) => (doorway: Doorway): boolean => openness(doorway, [eye]) > 0;
  const far: HotelSpot = [-60, 3, 4];
  const seen = seenFrom(far, viewFrom(far, [1, 0, 0]), isOpenFrom(far)).cells;
  assert.deepEqual([...seen].filter((name) => !lit.has(name)), []);
  assert.ok(seen.size > Math.min(6, windows.length), `${seen.size} seen`);
  assert.deepEqual([...seenFrom(far, viewFrom(far, [-1, 0, 0]), isOpenFrom(far)).cells], [OUTSIDE]);
}));

test('every lit window in the wall of the hotel belongs to a room one can enter', inEveryHotel((hotel) => {
  const { recipe, inRift } = hotel;
  const { along, levels, storey } = recipe;
  for (const place of villagePlaces()) for (let up = levels[0] * storey; up <= (levels[1] + 1) * storey; up += 2) for (let aside = along[0]; aside <= along[1]; aside += 2) {
    assert.equal(villageShare(place, inRift([0, up, aside])), 0, `a painted window may lie at ${up}, ${aside}`);
  }
}));

test('a shut door hides what is behind it', inEveryHotel((hotel) => {
  const { cells, windows, seenFrom } = hotel;
  const room = cells.find(({ name }) => !windows.some(({ cell }) => cell === name) && name.startsWith('the '))!;
  const inside: HotelSpot = [room.doorAt === 'far' ? room.low[0] + 0.4 : room.high[0] - 0.4, room.low[1] + 1.6, (room.low[2] + room.high[2]) / 2];
  for (const way of [[1, 0, 0], [-1, 0, 0]] as const) assert.deepEqual([...seenFrom(inside, viewFrom(inside, way), (doorway) => openness(doorway, [inside]) > 0).cells], [room.name]);
}));

test('only a few rooms are ever drawn at once by somebody walking through the hotel', inEveryHotel((hotel) => {
  const { cells, seenFrom } = hotel;
  const dice = diceOf(43, 7);
  const counts = cells.flatMap((cell) => [0, 1, 2, 3].map((turn) => {
    const eye = eyesIn(cell, dice);
    return seenFrom(eye, viewFrom(eye, [Math.cos(turn * 1.57), 0, Math.sin(turn * 1.57)]), (doorway) => openness(doorway, [eye]) > 0).cells.size;
  }));
  assert.ok(Math.max(...counts) <= 12, `${Math.max(...counts)} at once`);
}));

test('no two pieces of furniture stand in one another, and each stands within the walls of its room', inEveryHotel((hotel) => {
  const { cells, furniture } = hotel;
  for (const cell of cells) {
    const { stands } = furniture.get(cell.name)!;
    assert.ok(cell.kind !== 'room' || stands.length > 3, `${cell.name} is bare`);
    stands.forEach((one, nth) => {
      stands.slice(nth + 1).forEach((other) => assert.ok(!doMeet(one, other), `${cell.name}: ${one.name} at ${one.low} and ${other.name} at ${other.low}`));
      for (const corner of [one.low, one.high]) assert.ok(inBlock(cell, corner, SUNK_IN_WALL), `${cell.name}: ${one.name} leaves the room at ${corner}`);
    });
  }
}));

test('no piece of furniture stands in the way of a door', inEveryHotel((hotel) => {
  const { doorways, furniture } = hotel;
  for (const { from, to, low, high, closes, through } of doorways) {
    if (closes === 'glass') continue;
    const [ahead, aside] = through === 0 ? [AT_A_DOOR, AT_A_DOOR * 0.2] : [AT_A_DOOR * 0.2, AT_A_DOOR];
    const way: Block = { low: [low[0] - ahead, low[1], low[2] - aside], high: [high[0] + ahead, low[1] + HEAD, high[2] + aside] };
    for (const name of [from, to]) for (const stand of furniture.get(name)?.stands ?? []) assert.ok(!doMeet(way, stand), `${stand.name} blocks ${from} to ${to}`);
  }
}));

test('nobody walks through a piece that reaches from the floor to the knee', inEveryHotel((hotel) => {
  const { cells, furniture, solids, walls } = hotel;
  for (const { name, low } of cells) for (const stand of furniture.get(name)!.stands) {
    if (stand.low[1] > low[1] + 0.05 || stand.high[1] < low[1] + 0.45) continue;
    assert.ok(solids.some((solid) => !walls.includes(solid) && doMeet(solid, stand)), `${name}: ${stand.name} at ${stand.low}`);
  }
}));

test('what lies loose in a room is flat', inEveryHotel((hotel) => {
  const { furniture } = hotel;
  for (const [name, { blocks, stands }] of furniture) for (const one of blocks) assert.ok(one.high[1] - one.low[1] < 0.02 || stands.some((stand) => doMeet(stand, one)), `${name}: ${one.paint} at ${one.low}`);
}));

test('the ball that decides whether the hotel is in the picture holds all of it', inEveryHotel((hotel) => {
  const { walls, ball, front } = hotel;
  const corners = [
    ...[...walls, ...front.built, ...front.furnished.blocks].flatMap(({ low, high }) => [low, high].flatMap(([ahead]) => [low, high].flatMap(([, up]) => [low, high].map(([, , aside]): HotelSpot => [ahead, up, aside])))),
    ...front.furnished.turned.flatMap(({ at, outline }) => outline.flatMap(([wide, up]) => [-wide, wide].flatMap((out): readonly HotelSpot[] => [[at[0] + out, at[1] + up, at[2]], [at[0], at[1] + up, at[2] + out]]))),
  ];
  const farthest = Math.max(...corners.map((corner) => length(sub(corner, ball.centre))));
  assert.ok(farthest <= ball.radius + MEETS && farthest > ball.radius * 0.9, `${farthest} m`);
}));

test('a spot of the hotel goes out to the world and back unchanged, and lies where the rift has it', inEveryHotel((hotel) => {
  const { inRift, frameIn, site: { sill: [, deep] } } = hotel;
  const { radius } = ROOT_SPACE;
  const bends = (metres: number): number => (metres * Math.abs(deep)) / radius + metres ** 2 / (2 * radius) + LAID_WITHIN;
  const space = rootSpace({ foot: [0, 421, 30], inward: [1, 0, 0] });
  const place = frameIn(space);
  for (const spot of [[4, 5.8, 0], [-6, 0, -28], [8, 8, 30]] as const) {
    const world = worldOfHotel(place, spot);
    assert.ok(length(sub(spotInHotel(place, world), spot)) < 1e-6);
    assert.ok(length(sub(world, space.worldOf(inRift(spot)))) < bends(length(spot)), `${spot}`);
  }
}));
