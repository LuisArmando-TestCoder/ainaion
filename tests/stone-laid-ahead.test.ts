/** @central Holds that a stone is made ready in small parts before anybody reaches it: one column of its skin for a step at most, and nothing left to lay once a walker who came up to it puts a hand on it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, anyPerpendicular, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, createRocks, WORLD_SEED } from '../src/engine/world/index.ts';

const STEPS_A_SECOND = 60;
const PACE = 6;
const TOWERING = 8;

test('a stone is laid one column at a time, and is ready before a hand reaches it', () => {
  const rocks = createRocks(buildPlanet(WORLD_SEED), () => true);
  const laid = (): number => rocks.skins.reduce((sum, { levels: [finest] }) => sum + Array.from({ length: finest!.around }, (_, side) => Number(finest!.isLaid(side))).reduce((one, other) => one + other, 0), 0);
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
