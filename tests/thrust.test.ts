/** @central Holds the one thrust emitter to what every vessel and every ground reads from it: a steady beat, runs that join and part, force that falls with the gap, water and ground by their shares, a fixed most, and no work without a rider. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { turnToBasis } from '../src/engine/math/quaternion.ts';
import { length, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { BOARD_NOZZLE, createThrust, type Strike, THRUST, type ThrustSource } from '../src/engine/physics/thrust.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { groundMixAt } from '../src/engine/world/ground-kind.ts';
import { groundsAt, mattersIn } from '../src/engine/world/grounds.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { COMPARED } from '../verify/compared-planets.ts';

const RADIUS = 400;
const STEP = 1 / 60;
const SPOTS = Array.from({ length: 40 }, (_, index): Vec3 => {
  const high = 1 - (2 * index + 1) / 40;
  const wide = Math.sqrt(1 - high * high);
  return [wide * Math.cos(index * 2.4), high, wide * Math.sin(index * 2.4)];
});
const LAND: Ground = { under: () => ({ radius: RADIUS }), mixAt: () => ({ sand: 1 }) };
const over = (metres: number, high = 0.5): ThrustSource => {
  const angle = metres / RADIUS;
  const up: Vec3 = [Math.sin(angle), Math.cos(angle), 0];
  return { source: 'board', pose: { at: scale(up, RADIUS + high), turn: turnToBasis([0, 0, -1], up, [up[1], -up[0], 0]) }, nozzle: BOARD_NOZZLE, thrust: 1, steer: 0, fastest: 20 };
};
const ridden = (steps: number, ground: Ground = LAND, source = over) => {
  const thrust = createThrust();
  for (let step = 0; step < steps; step++) thrust.step(source(step * 0.3), ground, step * STEP, STEP);
  return thrust;
};

test('a rider strikes at a steady beat, oldest first, and a vessel finds its own speed', () => {
  const strikes = ridden(121).strikes(2);
  assert.equal(strikes.length, 21);
  strikes.slice(1).forEach((strike, index) => assert.ok(Math.abs(strike.since - strikes[index]!.since - THRUST.beat) < 1e-6));
  assert.ok(!strikes[0]!.joined && strikes.slice(1).every(({ joined }) => joined));
  assert.ok(Math.abs(length(strikes.at(-1)!.velocity) - 18) < 0.1);
});

test('a pause or a leap to another place begins a new run', () => {
  const thrust = ridden(31);
  assert.equal(thrust.step(over(9.3), LAND, 1.5, STEP)!.joined, false);
  assert.equal(thrust.step(over(60), LAND, 1.5 + STEP, STEP)!.joined, false);
});

test('the force falls with the gap and ends above it', () => {
  const forceAt = (high: number): number => ridden(61, LAND, (x) => over(x, high)).strikes(1).at(-1)?.force ?? 0;
  assert.ok(forceAt(0.3) > forceAt(1) && forceAt(1) > forceAt(2));
  assert.equal(ridden(61, LAND, (x) => over(x, 4)).strikes(1).length, 0);
});

test('the force and the width of the jet follow one smoothstep of the speed, up to the top', () => {
  const at = (speed: number): Strike => {
    const thrust = createThrust();
    for (let step = 0; step <= 120; step++) thrust.step(over(step * STEP * speed), LAND, step * STEP, STEP);
    return thrust.strikes(2).at(-1)!;
  };
  const [half, most, beyond] = [at(10), at(20), at(30)];
  const quarter = at(5);
  assert.ok(Math.abs(half.force / most.force - 0.5) < 0.01 && Math.abs(half.spread / most.spread - 0.5) < 0.01);
  assert.ok(Math.abs(quarter.force / most.force - 0.15625) < 0.01 && Math.abs(quarter.spread / most.spread - 0.15625) < 0.01);
  assert.ok(Math.abs(beyond.force - most.force) < 0.01 && Math.abs(beyond.spread - most.spread) < 0.01);
});

test('water, shore and ground are told apart by their shares', () => {
  const shareOfWater = (depth: number): number => ridden(1, { ...LAND, sea: RADIUS + depth }).strikes(0)[0]!.matter.water ?? 0;
  assert.equal(shareOfWater(-1), 0);
  assert.ok(shareOfWater(0.06) > 0.2 && shareOfWater(0.06) < 0.8);
  assert.equal(shareOfWater(1), 1);
});

test('no more strikes live than the card has room for, and they end', () => {
  const thrust = ridden(1200);
  assert.equal(thrust.strikes(20).length, THRUST.most);
  assert.equal(thrust.strikes(20 + THRUST.lasts).length, 0);
});

test('the names under a place hold the same shares as the mix a foot knows', () => {
  for (const recipe of Object.values(COMPARED)) {
    const planet = buildPlanet(7, recipe);
    for (const up of SPOTS) {
      const mix = groundMixAt(planet, up);
      const whole = Object.values(mix).reduce((sum, share) => sum + share, 0);
      const named = mattersIn(groundsAt(planet, up, mix, 4).matter).reduce((sum, [, share]) => sum + share, 0);
      assert.ok(Math.abs(whole - named) < 1e-6);
    }
  }
});
