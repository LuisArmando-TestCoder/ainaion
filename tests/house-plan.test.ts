/** @central Holds the painted house to its pictures: every place and opening of the floor is there, every room can be reached from the gate, what is locked never moves, a free room takes a room that fits, and nothing in it stands in another thing or before a door. The rule of its floor knows no house, so a market square is read by it too. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type ColourKey, floorPlanOf, PERSON } from '../src/engine/mappings/levels/index.ts';
import { block, doMeet, OUTSIDE } from '../src/engine/world/burrow/index.ts';
import { scale, normalize } from '../src/engine/math/vec3.ts';
import { HOTEL_SITES, hotelGround, type Hotel, HOTEL_STYLES, worldOfHotel, HOTELS, plannedHouse, recipeOf } from '../src/engine/world/hotel/index.ts';
import { PLANET, rootSpace } from '../src/engine/world/index.ts';
import { hotelFlesh } from '../src/engine/mesh/index.ts';

const DRAWN = (HOTELS as readonly Hotel[]).filter(({ site }) => site.picture !== undefined);
const LEAST_SEEDS = 12;
const STEP = 0.7;
const SUNK = 0.06;

test('every place of a drawn house can be walked to from its gate', () => {
  assert.ok(DRAWN.length > 0);
  for (const { cells, doorways } of DRAWN) {
    const reached = new Set([OUTSIDE]);
    cells.forEach(() => { for (const { from, to, closes } of doorways) if (closes !== 'glass' && (reached.has(from) || reached.has(to))) [from, to].forEach((name) => reached.add(name)); });
    assert.deepEqual(cells.filter(({ name }) => !reached.has(name)), []);
  }
});

test('locked rooms stay whatever the dice, and free rooms change with them and always fit', () => {
  const { picture } = HOTEL_SITES.house;
  const plans = Array.from({ length: LEAST_SEEDS }, (_, seed) => plannedHouse(picture, { ...recipeOf('house'), seed }, HOTEL_STYLES.house));
  const placed = plans.map(({ cells }) => cells.map(({ name, low, high }) => ({ name, at: [...low, ...high].map((metres) => metres.toFixed(2)).join() })));
  const placesOf = (wanted: string): number => new Set(placed.map((cells) => cells.find(({ name }) => name === wanted)?.at)).size;
  for (const locked of ['hall', 'the plum bedroom', 'the kitchen']) assert.equal(placesOf(locked), 1, locked);
  assert.ok(new Set(placed.map((cells) => cells.map(({ name }) => name).join())).size > 2);
  for (const cells of placed) assert.equal(new Set(cells.map(({ name }) => name)).size, cells.length);
});

test('nothing stands in another thing, in a wall or before a door, and every room has a seat', () => {
  for (const { cells, doorways, furniture } of DRAWN) for (const cell of cells) {
    const { stands, accepts } = furniture.get(cell.name)!;
    stands.forEach((one, nth) => stands.slice(nth + 1).forEach((other) => assert.ok(!doMeet(one, other), `${cell.name}: ${one.name} in ${other.name}`)));
    for (const { name, low, high } of stands) assert.ok([0, 2].every((axis) => low[axis]! >= cell.low[axis]! - SUNK && high[axis]! <= cell.high[axis]! + SUNK), `${cell.name}: ${name} leaves the room`);
    for (const { from, to, closes, through, low, high } of doorways) {
      if (closes === 'glass' || (from !== cell.name && to !== cell.name)) continue;
      const [ahead, aside] = through === 0 ? [STEP, 0] : [0, STEP];
      const before = block([low[0] - ahead, high[0] + ahead], [low[1], high[1]], [low[2] - aside, high[2] + aside]);
      for (const stand of stands) assert.ok(!doMeet(stand, before), `${cell.name}: ${stand.name} before a door`);
    }
    if (cell.kind !== 'hallway') assert.ok(accepts.some(({ takes, how }) => takes === PERSON && how.does === 'sits'), `${cell.name} has no seat: a field of seats needs 1.2 m toward what it gathers round`);
  }
});

test('a market square is read by the same rule, and an opening to nowhere is refused', () => {
  const key: ColourKey = { '#000000': null, '#aa3311': { takes: 'stall' }, '#ddccaa': { takes: 'square' }, '#00ffff': { takes: 'counter' } };
  const colours = ['#000000', '#aa3311', '#ddccaa', '#00ffff'];
  const planOf = (rows: readonly string[]): ReturnType<typeof floorPlanOf> => floorPlanOf({ metres: 1, what: { colours, rows }, holds: { colours: ['#ffffff'], rows: rows.map((row) => 'a'.repeat(row.length)) } }, key, ['counter']);
  const { places, openings: [counter] } = planOf(['abba', 'aada', 'cccc']);
  assert.equal(places.length, 2);
  assert.deepEqual([counter!.through, counter!.before?.accepting.takes, counter!.beyond?.accepting.takes], ['ahead', 'stall', 'square']);
  assert.throws(() => planOf(['aaaa', 'aada', 'aaaa']), /leads nowhere/);
});

test('where the reach of two buildings overlaps, each room keeps the floor of its own', () => {
  const space = rootSpace({ foot: scale(normalize([0.3, 0.8, 0.4]), PLANET.radius), inward: [0.2, 0.1, 1] });
  const ground = hotelGround(space, hotelFlesh);
  for (const hotel of HOTELS) for (const { low, high } of hotel.cells) assert.ok(ground.isHollow!(worldOfHotel(hotel.frameIn(space), [(low[0] + high[0]) / 2, low[1] + 1, (low[2] + high[2]) / 2])));
});
