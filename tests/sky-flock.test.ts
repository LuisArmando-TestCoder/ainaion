/** @central The ships while the menu slows the world: the picture is drawn many times between two steps, and ships and trails glide through all of them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSkyFlock } from '../src/app/sky-flock.ts';
import { SHIP_FLOATS, TRAIL_FLOATS } from '../src/engine/life/index.ts';
import { distanceBetween, length, type Vec3 } from '../src/engine/math/vec3.ts';
import { HOME, STEP } from './support/ship-sky.ts';
import { sunDirection } from '../src/engine/world/sky.ts';
import { WHALES } from '../src/engine/world/space-whale.ts';

const PICTURES_A_STEP = 10;

const pointAt = (floats: Float32Array, start: number): Vec3 => [floats[start]!, floats[start + 1]!, floats[start + 2]!];

test('in slow motion every picture moves the ships and their light by the same small amount', () => {
  const sky = createSkyFlock(HOME, 0, [], WHALES, sunDirection);
  let last: { readonly ship: Vec3; readonly nose: Vec3; readonly light: Vec3 } | undefined;
  for (let step = 1; step <= 120; step++) {
    sky.step(HOME, step * STEP, STEP);
    for (let picture = 1; picture <= PICTURES_A_STEP; picture++) {
      const { ships, shipTrails } = sky.shown(picture / PICTURES_A_STEP);
      const now = { ship: pointAt(ships, 12), nose: pointAt(ships, 8), light: pointAt(shipTrails, TRAIL_FLOATS / 2) };
      const evenly = (length(pointAt(ships, 16)) * STEP) / PICTURES_A_STEP;
      if (last && step > 2) {
        const moved = distanceBetween(now.ship, last.ship);
        assert.ok(Math.abs(moved - evenly) < 0.1 * evenly, `${moved.toFixed(4)} m where ${evenly.toFixed(4)} m is even`);
        assert.ok(distanceBetween(now.light, last.light) < 3 * evenly, 'the light jumps');
        assert.ok(distanceBetween(now.nose, last.nose) < 0.02, 'the nose jumps');
      }
      last = now;
    }
  }
  assert.equal(sky.shown(1).ships.length % SHIP_FLOATS, 0);
});
