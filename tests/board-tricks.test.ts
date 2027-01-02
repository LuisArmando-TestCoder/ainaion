/** @central The tricks a hoverboard does by itself, and what happens when a landing goes wrong: each trick ends the right way up, only what fits is begun, a key takes over, and a rider who comes down head first falls, gets up and has the board back. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD_TRICK_NAMES, BOARD_TRICKS, trickAt } from '../src/engine/anim/board-tricks.ts';
import { JOINTS } from '../src/engine/body/anatomy.ts';
import { rotateByQuaternion } from '../src/engine/math/dual-quaternion.ts';
import { distanceBetween, dot, length, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { HOVER, NO_RIDER_ASK, type RiderAsk, type RideLand, type RideState, setOff, stepRide } from '../src/engine/physics/hover-ride.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { chosen, forecast } from '../src/engine/physics/trick-flight.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const RADIUS = 420;
const FLAT: RideLand = { gravity: 9.8, heightAt: () => RADIUS };
const UP: Vec3 = [0, 1, 0];
const AHEAD: RiderAsk = { ...NO_RIDER_ASK, throttle: 1, tricks: BOARD_TRICK_NAMES };
const aloftAt = (metres: number, rises = 0): RideState => ({ ...setOff([0, RADIUS + metres, 0], [0, 0, 1], [0, rises, 13]), airFor: HOVER.air.from });

test('every trick begins and ends the right way up, with the deck under the feet', () => {
  for (const name of BOARD_TRICK_NAMES) {
    for (const lead of [1, -1] as const) {
      for (const share of [0, 1]) {
        const { turn, deck, gap, folds, holds } = trickAt(name, share, lead);
        assert.ok(dot(rotateByQuaternion(turn, UP), UP) > 0.9999 && dot(rotateByQuaternion(deck, UP), UP) > 0.9999, `${name} at ${share}`);
        assert.ok(Math.abs(rotateByQuaternion(deck, [0, 0, 1])[0]) < 1e-6 && Math.abs(rotateByQuaternion(turn, [0, 0, 1])[0]) < 1e-6);
        assert.ok(gap + folds + holds < 1e-6, `${name} still holds on at ${share}`);
      }
    }
  }
});

test('a long fall gives the greatest trick, a short one a quick one, and no room or a wall none', () => {
  const fallen = (metres: number): ReturnType<typeof forecast> => forecast([0, RADIUS + metres, 0], [0, 0, 13], FLAT);
  assert.equal(chosen(fallen(24), BOARD_TRICK_NAMES, []), 'The 900');
  assert.notEqual(chosen(fallen(24), BOARD_TRICK_NAMES, ['The 900']), 'The 900');
  const short = chosen(fallen(5), BOARD_TRICK_NAMES, []);
  assert.ok(short && BOARD_TRICKS[short].seconds < 1);
  assert.equal(chosen(fallen(1.6), BOARD_TRICK_NAMES, []), null);
  const narrow = forecast([0, RADIUS + 24, 0], [0, 0, 13], { ...FLAT, isTrunk: (at) => Math.abs(at[0]) > 0.5 });
  const inTheGap = chosen(narrow, BOARD_TRICK_NAMES, []);
  assert.ok(inTheGap && BOARD_TRICKS[inTheGap].room <= 0.4);
  const walled = forecast([0, RADIUS + 24, 0], [0, 0, 13], { ...FLAT, heightAt: (toward) => RADIUS + (toward[2] * RADIUS > 12 ? 60 : 0) });
  assert.equal(chosen(walled, BOARD_TRICK_NAMES, []), null);
});

test('whatever it begins it lands on its deck, and a key takes over without a jump', () => {
  for (const metres of [4, 7, 11, 16, 24]) {
    let state = aloftAt(metres);
    let hasFlown = false;
    for (let t = 0; t < 4; t += STEP) {
      const { state: next, bails } = stepRide(state, AHEAD, FLAT, STEP);
      assert.ok(!bails, `it falls from ${metres} m`);
      hasFlown ||= next.trick !== null;
      state = next;
    }
    assert.ok(hasFlown && dot(state.up, normalize(state.at)) > 0.99, `from ${metres} m`);
  }
  let state = aloftAt(24);
  for (let t = 0; t < 1.2; t += STEP) {
    const { state: next } = stepRide(state, { ...AHEAD, steer: t > 0.7 ? 1 : 0 }, FLAT, STEP);
    assert.ok(distanceBetween(next.up, state.up) < 0.25);
    if (t > 0.72) assert.equal(next.trick, null);
    state = next;
  }
});

test('a landing a little askew is a wobble, one on the head is a fall', () => {
  const landing = (tips: number): boolean => {
    let state: RideState = { ...aloftAt(1.7), airFor: 0.5, up: [0, Math.cos(tips), Math.sin(tips)], nose: [0, -Math.sin(tips), Math.cos(tips)], level: UP };
    for (let t = 0; t < 0.4; t += STEP) {
      const { state: next, bails } = stepRide(state, NO_RIDER_ASK, FLAT, STEP);
      if (bails) return true;
      state = next;
    }
    return false;
  };
  assert.equal(landing(0.5), false);
  assert.equal(landing(Math.PI), true);
});

const CLIFF: Ground = { under: (direction) => ({ radius: PLANET.radius + (direction[1] * PLANET.radius < 30 && direction[2] > 0 ? 16 : 0) }) };

function thrownRider(keepsOn: boolean, land = CLIFF): { readonly lowest: number; readonly simulation: Simulation; readonly stages: ReadonlySet<string>; readonly farthest: number; readonly upright: number | null; readonly apart: number } {
  const simulation = createSimulation(land, normalize([0, 0, PLANET.radius]), UP);
  simulation.boarding.give();
  simulation.turnRide();
  const stages = new Set<string>();
  let lowest = Infinity;
  let [farthest, hasFallen, upright, apart]: [number, boolean, number | null, number] = [0, false, null, 0];
  for (let t = 0; t < 14; t += STEP) {
    const height = length(simulation.walker().position) - PLANET.radius;
    const isOn = !hasFallen || keepsOn;
    simulation.step({ forward: isOn && hasFallen ? 1 : 0, turn: 0, rider: { ...NO_RIDER_ASK, throttle: isOn ? 1 : 0, crouches: !hasFallen && simulation.boarding.now()?.isAloft === true && height < 8 } }, STEP);
    hasFallen ||= simulation.sprawling.isSprawling();
    lowest = Math.min(lowest, length(simulation.boarding.placed().at) - PLANET.radius);
    if (hasFallen) stages.add(simulation.boarding.stage());
    const metres = distanceBetween(simulation.boarding.placed().at, simulation.walker().position);
    if (hasFallen && upright === null && !simulation.sprawling.isSprawling()) [upright, apart] = [t, metres];
    if (simulation.boarding.stage() === 'away') farthest = Math.max(farthest, metres);
    assert.ok(JOINTS.every((joint) => simulation.body()[joint].every(Number.isFinite)));
  }
  return { lowest, simulation, stages, farthest, upright, apart };
}

test('whoever lands on their head gets up again, and the board drives back and waits beside them', () => {
  const { simulation, farthest, upright, apart } = thrownRider(false);
  assert.ok(upright !== null && farthest > 2, `the board flew ${farthest.toFixed(1)} m off`);
  assert.ok(apart < 2.2, `it is ${apart.toFixed(1)} m away when they stand`);
  assert.equal(simulation.boarding.stage(), 'away');
  const { at, turn } = simulation.boarding.placed();
  assert.ok(distanceBetween(at, simulation.walker().position) < 1);
  assert.ok(dot(rotateByQuaternion(turn, [0, 0, 1]), simulation.walker().forward) > 0.95);
  assert.ok(simulation.turnRide() && simulation.boarding.isRiding());
});

test('a fall into water leaves the rider swimming and the board afloat beside them', () => {
  const lake: Ground = { sea: PLANET.radius, under: (direction) => ({ radius: PLANET.radius + (direction[1] * PLANET.radius < 30 && direction[2] > 0 ? 16 : -6) }) };
  const { simulation, lowest } = thrownRider(false, lake);
  assert.ok(simulation.walker().swim > 0.5);
  assert.equal(simulation.boarding.stage(), 'away');
  assert.ok(lowest > -1.5, `the board sank to ${lowest.toFixed(1)} m`);
  assert.ok(distanceBetween(simulation.boarding.placed().at, simulation.walker().position) < 1.5);
});

test('whoever keeps holding forward is back on the board by themselves', () => {
  const { simulation, stages } = thrownRider(true);
  assert.deepEqual([...stages].slice(0, 2), ['away', 'riding']);
  assert.ok(simulation.boarding.isRiding());
});
