/** @central The hyperdrive carries a ship from one planet to the other through one real space: it sets out by itself once it leaps far enough toward the other planet, gives way to every body, stays slower than light, and arrives in the frame of the planet it flew to. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createShipCrossing } from '../src/app/ship-crossing.ts';
import { distanceBetween, facingTurn, length, scale, type Vec3 } from '../src/engine/math/index.ts';
import { type Craft, standingCraft } from '../src/engine/physics/index.ts';
import { DEEP_CROSSING, FIRST_PLANET, rootSpace, spacePlace, volunaAt, wayToPlanet } from '../src/engine/world/index.ts';
import { type PlanetName, SPACE_GATES, starMapOf } from '../src/game/space.ts';

const STEP = 1 / 60;
const LIGHT = 299792.458 * 5000;
const map = starMapOf(FIRST_PLANET, volunaAt(rootSpace({ foot: [0, 430, 0], inward: [0, 0, 1] })));

function leapingToward(planet: PlanetName, to: PlanetName, away: number): Craft {
  const way = wayToPlanet(map, spacePlace(planet, [0, 0, 0]), to);
  return { ...standingCraft({ at: scale(way, away), turn: facingTurn(way, [0, 1, 0]) }), mode: 'flying', leap: 1 };
}

test('a ship that leaps toward the other planet is there after the time a crossing takes, and grazes nothing', () => {
  for (const [from, to] of [['terra', 'voluna'], ['voluna', 'terra']] as const) {
    const crossing = createShipCrossing({ map, seconds: () => 0, awaits: () => false });
    let flown: { craft: Craft; planet: PlanetName } = { craft: leapingToward(from, to, SPACE_GATES[from].leavesAt + 1), planet: from };
    let seconds = 0;
    do {
      flown = crossing.step(flown, STEP)!;
      seconds += STEP;
      const now = crossing.now();
      const adrift = crossing.adrift(flown.craft.at);
      if (!now || !adrift) break;
      assert.ok(now.metresPerSecond < LIGHT);
      const place = adrift.metres.map((metres, axis) => metres + flown.craft.at[axis]!) as unknown as Vec3;
      for (const { name, at, radius } of map.bodiesAt(0)) assert.ok(distanceBetween(place, at) > radius * 1.2, name);
    } while (seconds < 60);
    assert.ok(Math.abs(seconds - DEEP_CROSSING.seconds) < 0.1);
    assert.equal(flown.planet, to);
    assert.ok(Math.abs(length(flown.craft.at) - SPACE_GATES[to].arrivesAt) < 1);
  }
});

test('a ship near the ground, or one that looks elsewhere, stays with its planet', () => {
  const crossing = createShipCrossing({ map, seconds: () => 0, awaits: () => false });
  assert.equal(crossing.step({ craft: leapingToward('terra', 'voluna', 5000), planet: 'terra' }, STEP), null);
  const away = leapingToward('terra', 'voluna', 120000);
  assert.equal(crossing.step({ craft: { ...away, at: scale(away.at, -1), turn: facingTurn(scale(away.at, -1), [0, 1, 0]) }, planet: 'terra' }, STEP), null);
});

test('a crossing waits in the middle of the way while the land beyond is still being made', () => {
  const crossing = createShipCrossing({ map, seconds: () => 0, awaits: () => true });
  let flown: { craft: Craft; planet: PlanetName } = { craft: leapingToward('terra', 'voluna', 120000), planet: 'terra' };
  for (let step = 0; step < 60 / STEP; step++) flown = crossing.step(flown, STEP)!;
  assert.ok(Math.abs(crossing.now()!.secondsLeft - DEEP_CROSSING.seconds / 2) < 2 * STEP);
});
