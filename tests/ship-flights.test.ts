/** @central The flock over long flights, stunts included: outside every whale's room and path and the tree of light, never touching, never jerked and never scattered. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOUD_LAYER } from '../src/engine/gpu/shaders/composite.wgsl.ts';
import { FLOCK, STUNT_NAMES } from '../src/engine/life/index.ts';
import { gapTo } from '../src/engine/math/capsule.ts';
import { distanceBetween, length, scale } from '../src/engine/math/vec3.ts';
import { DAY_SECONDS } from '../src/engine/world/sky.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

import { fly, HOME, HULL, LOW_WHALES, MOST_PULL, pairs, STEP } from './support/ship-sky.ts';

const STRAY_METRES = 350;

for (const [name, flight] of [
  ['the whales of the world', { start: 0, seconds: 600 }],
  ['whales swimming at the height of the ships, flying stunts whenever it can', { start: 0, seconds: 600, whales: LOW_WHALES, eager: true, stunts: 2 }],
  ['whales swimming low, from the other side of the planet', { start: DAY_SECONDS / 2, seconds: 600, whales: LOW_WHALES, eager: true, stunts: STUNT_NAMES.length, viewer: scale(HOME, -1) }],
] as const) {
  test(`among ${name}: no ship enters a whale's room, its path or the tree, none touch, and no ship is ever jerked`, () => {
    let nearest = Infinity;
    let closest = Infinity;
    let hardest = 0;
    let straying = 0;
    let watched = 0;
    const flown = new Set<string>();
    const shapes = new Set<string>();
    fly(flight, ({ flock, before, now }) => {
      const { ships } = flock;
      const wing = Math.min(...ships.map(({ at }) => length(at))) - HULL;
      assert.ok(wing > PLANET.radius + CLOUD_LAYER.top, `${wing}`);
      ships.forEach(({ at }) => now.closed.forEach((room) => (nearest = Math.min(nearest, gapTo(room, at)))));
      pairs(ships).forEach(([a, b]) => {
        const apart = distanceBetween(a.at, b.at);
        closest = Math.min(closest, apart);
        straying += Number(apart > STRAY_METRES);
        watched += 1;
      });
      ships.forEach((ship, index) => (hardest = Math.max(hardest, distanceBetween(ship.velocity, before.ships[index]!.velocity) / STEP)));
      if (flock.stunt) flown.add(flock.stunt.name);
      shapes.add(flock.formation.shape);
    });
    assert.ok(nearest > 1, `${nearest.toFixed(2)} m from a room`);
    assert.ok(closest > FLOCK.neverNearer && FLOCK.neverNearer > 2 * HULL, `${closest.toFixed(2)} m between two ships`);
    assert.ok(hardest < MOST_PULL, `${hardest.toFixed(0)} m/s²`);
    assert.ok(straying / watched < 0.06, `${((straying / watched) * 100).toFixed(1)}% of the time apart`);
    assert.ok(shapes.size >= 6, [...shapes].join(' '));
    if ('stunts' in flight) assert.ok(flown.size >= flight.stunts, `flew ${[...flown].join(', ')}`);
  });
}
