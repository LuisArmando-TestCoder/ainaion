/** @central The room of a body also stops it. Whoever walks straight against something slimmer or more slanted than his feeler sees is held back by the room round his trunk, and then he stands still instead of walking on the spot. Along a wall he walks on. Add new shapes to STOPS. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSimulation, PACES } from '../src/engine/physics/index.ts';
import { EAST, type Local, localOf, ORIGIN, shapedTerrain } from './support/terrains.ts';

const TICK = 1 / 60;
const TICKS = 300;
const WALL = 3;

const STOPS = {
  'an inner corner': ({ east, north }: Local) => east + Math.abs(north) * 0.8 > 4,
  'a wall at a slant': ({ east, north }: Local) => east * 0.8 + north * 0.6 > 3,
  'a slim pillar beside the middle': ({ east, north }: Local) => Math.hypot(east - 4, north - 0.1) < 0.2,
  'a wall square ahead': ({ east }: Local) => east > 3,
} as const;

function walking(isWall: (at: Local) => boolean) {
  const simulation = createSimulation(shapedTerrain((at) => (isWall(at) ? WALL : 0)), ORIGIN, EAST);
  const film = Array.from({ length: TICKS }, () => {
    simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
    return simulation.walker().blocked;
  });
  return { film, simulation };
}

for (const [name, isWall] of Object.entries(STOPS)) {
  test(`${name} stops him once, and he stays stopped`, () => {
    const { film, simulation } = walking(isWall);
    assert.equal(film.filter((blocked, tick) => tick > 0 && blocked !== film[tick - 1]).length, 1);
    assert.equal(simulation.walker().speed, 0);
  });
}

test('a wall he walks along does not stop him, and he walks away from one when he turns', () => {
  const along = walking(({ north }) => north > 0.3);
  assert.ok(along.film.every((blocked) => !blocked));
  const { simulation } = walking(STOPS['a wall square ahead']);
  for (let tick = 0; tick < TICKS; tick++) simulation.step({ forward: PACES.walk, turn: 1 }, TICK);
  const { east, north } = localOf(simulation.walker().position);
  for (let tick = 0; tick < TICKS; tick++) simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
  const later = localOf(simulation.walker().position);
  assert.ok(simulation.walker().speed > 0 || Math.hypot(later.east - east, later.north - north) > 1);
});
