/** @central Holds what the hotels make out of levels to its word, whatever the dice: every place is filled, nothing stands in another thing or before the arch, each thing is as large as it says, and there is always somewhere to sit and something on the table, and whoever comes in through the arch can walk up to every seat and every small thing. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PERSON, standingAt } from '../src/engine/mappings/levels/index.ts';
import { HANDLING } from '../src/engine/physics/handling.ts';
import { SEATING } from '../src/engine/physics/seating.ts';
import { WAY_ROUND } from '../src/engine/physics/way-round.ts';
import { type Block, block, boundsOf, doMeet, middleOf, OUTSIDE } from '../src/engine/world/burrow/index.ts';
import { composedRoom, type Furnished, HOTEL_CATALOGUE, HOTEL_COMPOSER, HOTEL_LEVELS, HOTELS, MOST_LAMPS, roomIn, together } from '../src/engine/world/hotel/index.ts';
import { GATHERING_ROOM } from '../src/engine/world/hotel/levels/1/gathering-room.ts';

const THROWS = 60;
const SUNK = 0.02;
const NAME = 'the gathering room';
const WALK = { grid: 0.05, body: 0.3, over: WAY_ROUND.levels, under: 1.8, sits: SEATING.reach, takes: HANDLING.reach - WAY_ROUND.cell } as const;
const house = HOTELS.find(({ cells }) => cells.some(({ name }) => name === NAME))!;
const cell = house.cellNamed(NAME);
const rooms: readonly Furnished[] = Array.from({ length: THROWS }, (_, nth) => together(composedRoom(NAME)(roomIn({ ...cell, dice: (1 + nth / THROWS) / 2 }))));

test('whatever the dice, every place of the room is filled', () => {
  for (let seed = 0; seed < THROWS; seed++) assert.deepEqual(HOTEL_COMPOSER.emptyIn(standingAt(HOTEL_CATALOGUE.named(NAME), seed * 83777)), []);
});

test('whatever the dice, nothing stands in another thing, in a wall or before the arch', () => {
  const { aside, half, deep } = GATHERING_ROOM.arch;
  const way = block([cell.low[0], cell.low[0] + deep], [0, GATHERING_ROOM.tall], [aside - half, aside + half]);
  for (const { stands } of rooms) {
    stands.forEach((one, nth) => stands.slice(nth + 1).forEach((other) => assert.ok(!doMeet(one, other), `${one.name} in ${other.name}`)));
    for (const stand of stands) {
      assert.ok([0, 1, 2].every((axis) => stand.low[axis]! >= cell.low[axis]! - SUNK && stand.high[axis]! <= cell.high[axis]! + SUNK), `${stand.name} leaves the room`);
      assert.ok(!doMeet(stand, way), `${stand.name} before the arch`);
    }
  }
});

test('whatever the dice, there are seats, things on the tables and no more lamps than a room can hold', () => {
  for (const { accepts, laid, lamps } of rooms) {
    assert.ok(accepts.filter(({ takes }) => takes === PERSON).length >= 5);
    assert.ok(laid.length >= 10 && lamps.length <= MOST_LAMPS, `${laid.length} things, ${lamps.length} lamps`);
  }
  assert.ok(new Set(rooms.map(({ stands }) => stands.map(({ name }) => name).join())).size > 5, 'all rooms are alike');
});

function walkedFromArch(stands: readonly Block[]): readonly (readonly [number, number])[] {
  const { grid, body, over, under } = WALK;
  const inWay = stands.filter(({ low, high }) => low[1] < under && high[1] > over);
  const isOpen = (x: number, z: number): boolean => x > cell.low[0] + body && x < cell.high[0] - body && z > cell.low[2] + body && z < cell.high[2] - body
    && inWay.every(({ low, high }) => Math.hypot(Math.max(low[0] - x, x - high[0], 0), Math.max(low[2] - z, z - high[2], 0)) >= body);
  const start: readonly [number, number] = [cell.low[0] + body + grid, GATHERING_ROOM.arch.aside];
  const walked = [start];
  const seen = new Set(['0,0']);
  const steps = [[0, 0]];
  for (const [ahead, aside] of steps) for (const [more, across] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const next = [ahead! + more, aside! + across];
    const spot = [start[0] + next[0]! * grid, start[1] + next[1]! * grid] as const;
    if (seen.has(next.join()) || !isOpen(...spot)) continue;
    seen.add(next.join());
    steps.push(next);
    walked.push(spot);
  }
  return walked;
}

test('whatever the dice, every seat and every small thing can be walked up to from the arch', () => {
  for (const { stands, accepts, laid } of rooms) {
    const walked = walkedFromArch(stands);
    const isNear = (at: readonly number[], far: number): boolean => walked.some(([x, z]) => Math.hypot(at[0]! - x, at[2]! - z) <= far);
    assert.deepEqual(accepts.filter(({ takes, where }) => takes === PERSON && !isNear(where.at, WALK.sits)).map(({ where }) => where.at), []);
    assert.deepEqual(laid.filter(({ at }) => !isNear(at, WALK.takes)).map(({ name, at }) => `${name} at ${at}`), []);
  }
});

test('each thing of level 0 is as large as it says', () => {
  const plain = roomIn({ name: 'plain', kind: 'hall', level: 0, dice: 1, doorAt: 'far', ...block([0, 8], [0, 2.4], [-4, 4]) });
  for (const { id, made, footing: { out } } of HOTEL_LEVELS[0]!) {
    const { stands } = made!(plain);
    if (stands.length === 0) continue;
    const bounds = boundsOf(stands);
    for (const [nth, axis] of ([[0, 0], [1, 2]] as const)) assert.ok(Math.max(Math.abs(bounds.low[axis]), Math.abs(bounds.high[axis])) <= out[nth]! + SUNK, `${id} reaches ${bounds.low[axis].toFixed(3)} to ${bounds.high[axis].toFixed(3)} and says ${out[nth]}`);
  }
});

test('the room lies behind the hallway, in line with the gate and the fire', () => {
  const wayTo = (wanted: string, before: string): Block => house.doorways.find(({ from, to }) => from === before && to === wanted)!;
  const fire = boundsOf(house.furniture.get(NAME)!.stands.filter(({ name }) => name === 'hearth'));
  const middles = [wayTo('hall', OUTSIDE), wayTo('hallway 0.0', 'hall'), wayTo(NAME, 'hallway 0.0'), fire].map((each) => middleOf(each, 2));
  assert.ok(Math.max(...middles) - Math.min(...middles) < 0.02, middles.join());
});
