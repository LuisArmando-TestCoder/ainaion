/** @central Holds that the air and the dust meet the hull where it is drawn: the field of distances is negative inside the hull alone, and what the pass reads from two pictures of a boat is how it really moved. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movedBetween } from '../src/engine/gpu/hull-dust-pass.ts';
import { turnAbout } from '../src/engine/math/quaternion.ts';
import { HULL_DUST, hullField } from '../src/engine/world/hull-thrust.ts';

const { grid, least, most } = HULL_DUST.field;
const field = hullField();
const awayAt = (place: readonly [number, number, number]): number => {
  const [x, y, z] = place.map((metres, axis) => Math.floor(((metres - least[axis]!) / (most[axis]! - least[axis]!)) * grid[axis]!)) as [number, number, number];
  return field[z * grid[0] * grid[1] + y * grid[0] + x]!;
};

test('the hull is solid for the dust, and the air round it is free', () => {
  assert.ok(awayAt([0, 0.1, 0]) < 0);
  for (const place of [[0, -0.5, 0], [1, 0.1, 0], [0, 0.9, 0], [0, 0.1, 2.5]] as const) assert.ok(awayAt(place) > 0.1, place.join(' '));
});

test('the pass reads how a boat moves and turns from two pictures of it', () => {
  const blades = [[0, 0, 0], [0, 0, 0]] as const;
  const seconds = 0.02;
  const { velocity, turning } = movedBetween({ turn: [0, 0, 0, 1], at: [0, 0, 0], blades }, { turn: turnAbout([0, 1, 0], 0.01), at: [0, 0, 0.04], blades }, seconds);
  assert.ok(Math.abs(velocity[2] - 2) < 1e-9 && Math.abs(turning[1] - 0.5) < 1e-3);
});
