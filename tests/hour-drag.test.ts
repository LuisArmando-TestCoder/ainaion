import assert from 'node:assert/strict';
import { test } from 'node:test';
import { secondsDragged } from '../src/app/hour-drag.ts';
import { distanceBetween } from '../src/engine/math/vec3.ts';
import { createPlanetTurn } from '../src/engine/world/planet-turn.ts';
import { DAY_SECONDS, FIRST_HOME, localClock, sunDirection } from '../src/engine/world/sky.ts';

const NOW = 100;

test('a drag across the window is one day, forward to the right and back to the left', () => {
  assert.equal(secondsDragged(800, 800), DAY_SECONDS);
  assert.equal(secondsDragged(-400, 800), -DAY_SECONDS / 2);
});

test('turning the planet moves the hour and the sun both ways, and never the clock of life', () => {
  const turn = createPlanetTurn();
  const hour = (): number => localClock(FIRST_HOME, turn.sunSeconds(NOW)).hour;
  const [before, sun] = [hour(), turn.sunAt(NOW)];
  turn.turnBy(-DAY_SECONDS / 24);
  assert.ok(Math.abs(((before - hour() + 24) % 24) - 1) < 1e-9);
  assert.ok(distanceBetween(turn.sunAt(NOW), sunDirection(NOW - DAY_SECONDS / 24)) < 1e-9);
  assert.ok(Math.abs(turn.lifeSeconds(turn.sunSeconds(NOW)) - NOW) < 1e-9);
  turn.turnBy(DAY_SECONDS / 24);
  assert.ok(distanceBetween(turn.sunAt(NOW), sun) < 1e-9);
});
