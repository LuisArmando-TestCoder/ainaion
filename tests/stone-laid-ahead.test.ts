/** @central Holds that a stone is made ready in small parts before anybody reaches it: one column of its skin for a step at most, and nothing left to lay once a walker who came up to it puts a hand on it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nearestFirst } from '../src/app/stones/nearest-first.ts';
import { add, anyPerpendicular, hurried, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, finestColumnsPatiently, rockModels, type Rocks, rocksFrom, strewRocksPatiently, WORLD_SEED } from '../src/engine/world/index.ts';

const STEPS_A_SECOND = 60;
const PACE = 6;
const TOWERING = 8;
const planet = buildPlanet(WORLD_SEED);
const models = rockModels(WORLD_SEED);
const strewn = hurried(strewRocksPatiently(planet, models, () => true));
const freshRocks = (): Rocks => rocksFrom(planet, models, strewn, () => true);

const columnsLaid = (rocks: Rocks): number => rocks.skins.reduce((sum, { levels: [finest] }) => sum + Array.from({ length: finest!.around }, (_, side) => Number(finest!.isLaid(side))).reduce((one, other) => one + other, 0), 0);

test('a stone is laid one column at a time, and is ready before a hand reaches it', () => {
  const rocks = freshRocks();
  const laid = (): number => columnsLaid(rocks);
  const rock = rocks.all.find(({ kind, reach }) => kind === 'mesa' && reach > TOWERING)!;
  const aside = anyPerpendicular(rock.up);
  const beside = (metres: number): Vec3 => add(add(rock.foot, scale(aside, rock.reach + metres)), scale(rock.up, 1));
  for (let metres = 12; metres > 0; metres -= PACE / STEPS_A_SECOND) {
    const before = laid();
    rocks.layAhead(beside(metres));
    assert.ok(laid() - before <= 1);
  }
  const ready = laid();
  for (let metres = 0; metres > -2; metres -= 0.1) {
    const at = beside(metres);
    rocks.feltAt(normalize(at));
    rocks.hullAt(at).outside(at, 1);
    rocks.holds(at);
  }
  assert.ok(ready > 10);
  assert.equal(laid(), ready);
});

test('no question lays stone: until a thread has made it the plain shape answers, and from then on the stone as it is drawn', () => {
  const rocks = freshRocks();
  const rock = rocks.all.find(({ kind, reach }) => kind === 'mesa' && reach > TOWERING)!;
  const aside = anyPerpendicular(rock.up);
  const places = Array.from({ length: 60 }, (_, at) => add(add(rock.foot, scale(aside, rock.reach - at * 0.1)), scale(rock.up, 2 + (at % 7))));
  const answers = (): readonly number[] => places.flatMap((at) => [rocks.feltAt(normalize(at)), rocks.hullAt(at).outside(at, 1), Number(rocks.holds(at)), Number(rocks.bears(at))]);
  const plain = answers();
  assert.equal(columnsLaid(rocks), 0);
  rocks.takeStone(rock.model, hurried(finestColumnsPatiently({ model: rocks.models[rock.model]!, seed: WORLD_SEED })));
  const fine = answers();
  assert.equal(columnsLaid(rocks), rocks.skins[rock.model]!.levels[0]!.around);
  assert.notDeepEqual(fine, plain);
  const other = freshRocks();
  places.forEach((at) => hurried(other.readyAround(at)));
  assert.deepEqual(places.map((at) => other.hullAt(at).outside(at, 1)), places.map((at) => rocks.hullAt(at).outside(at, 1)));
});

test('the thread makes the stone nearest to the one who arrives first', () => {
  const rocks = freshRocks();
  const rock = rocks.all.at(-1)!;
  const order = nearestFirst(rocks, rock.up);
  assert.equal(order[0], rock.model);
  assert.equal(new Set(order).size, rocks.models.length);
});
