import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STILL, steerIntent } from '../src/app/steering.ts';
import { cross, dot, length, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { LEAVING_WATER, SAILING, thrustOf } from '../src/engine/physics/air-sailing.ts';
import { type Boating, createBoating, NO_ROWING, type OarCommands } from '../src/engine/physics/boating.ts';
import { type FloatWorld, stillWorld } from '../src/engine/physics/floating.ts';
import { type BoatState, hullPlaced, placedPoint } from '../src/engine/physics/rowboat.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { type Ground, STEP_UP } from '../src/engine/physics/walker.ts';
import { ROWBOAT } from '../src/engine/world/rowboat.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const UP: Vec3 = [0, 0, 1];
const BOW: Vec3 = [0, 1, 0];
const BESIDE = normalize([cross(UP, BOW)[0] * 1.4, 0, SEA]);
const BOTH: OarCommands = [{ pull: 1, hard: false, hold: false }, { pull: 1, hard: false, hold: false }];
const BACK: OarCommands = [{ pull: -1, hard: false, hold: false }, { pull: -1, hard: false, hold: false }];
const metresAlong = (direction: Vec3): number => Math.atan2(direction[1], direction[2]) * SEA;
const landRising = (heightAt: (along: number) => number): Ground => ({ under: (direction) => ({ radius: SEA + heightAt(metresAlong(direction)) }), sea: SEA });
const LAKE = landRising(() => -3);

interface Outing {
  readonly simulation: Simulation;
  readonly boating: Boating;
  readonly boat: () => BoatState;
  readonly row: (oars: OarCommands, seconds: number, climbs?: number, each?: () => void) => void;
}

function aboard(ground: Ground, world: FloatWorld = stillWorld(ground)): Outing {
  const boating = createBoating([{ up: UP, bow: BOW }], world, []);
  const simulation = createSimulation(ground, BESIDE, BOW, undefined, boating);
  const row: Outing['row'] = (oars, seconds, climbs = 0, each = () => undefined) => {
    for (let t = 0; t < seconds; t += STEP) {
      simulation.step({ ...steerIntent(STILL, BOW, simulation.walker()), oars, climbs }, STEP);
      each();
    }
  };
  row(NO_ROWING, 0.3);
  assert.ok(simulation.stepAboard());
  row(NO_ROWING, 14);
  assert.ok(simulation.isAboard() && !simulation.isBoarding());
  return { simulation, boating, boat: () => boating.boats()[0]!, row };
}

function risen(ground: Ground, world?: FloatWorld): Outing {
  const out = aboard(ground, world);
  out.row(BOTH, SAILING.risesAfter * 0.7);
  out.row(BACK, SAILING.risesAfter * 0.9);
  assert.ok(out.simulation.turnWings(), 'the boat did not leave the water');
  return out;
}

test('a boat leaves the water only after it has been rowed for a while', () => {
  const { simulation, boat, row } = aboard(LAKE);
  assert.equal(simulation.turnWings(), false);
  row(BOTH, SAILING.risesAfter + 4);
  assert.ok(simulation.sailing.mayRise() && simulation.turnWings());
  row(BOTH, 8);
  assert.ok(boat().radius - SEA > SAILING.risesTo, 'it did not rise');
});

test('the air bears it like water: slow, on the same oars, and at its height when it is let be', () => {
  const { simulation, boat, row } = risen(LAKE);
  row(BOTH, 14);
  assert.ok(simulation.walker().speed > 1.4 && simulation.walker().speed < 3, `${simulation.walker().speed} m/s`);
  const { radius } = boat();
  row(NO_ROWING, 10);
  assert.ok(Math.abs(boat().radius - radius) < 0.3, 'it did not keep its height');
  row(NO_ROWING, 4, 1);
  assert.ok(boat().radius > radius + 2, 'it did not climb');
});

test('nothing in the air touches the water, and it comes down softly and is afloat again', () => {
  const { simulation, boat, row } = risen(LAKE);
  row(BOTH, 6);
  row(BOTH, 5, 0, () => assert.ok(simulation.limbsInWater().every(({ under, crossing }) => under === 0 && crossing === null)));
  assert.ok(simulation.turnWings());
  let hardest = 0;
  let before = boat().radius;
  row(NO_ROWING, 14, 0, () => {
    hardest = Math.max(hardest, (before - boat().radius) / STEP);
    before = boat().radius;
  });
  assert.equal(boat().aloft, null);
  assert.equal(boat().radius, SEA);
  assert.ok(hardest < SAILING.settles * 1.3, `it came down at ${hardest} m/s`);
});

test('it follows a hill, hovers over land, and lies on the ground once it is left', () => {
  const hill = landRising((along) => (along < 30 ? -3 : Math.min(12, -3 + (along - 30) * 0.35)));
  const { simulation, boat, row } = risen(hill);
  let deepest = 0;
  const watch = (): void => {
    for (const along of [ROWBOAT.stern, 0, ROWBOAT.bow]) {
      const keel = placedPoint(hullPlaced(boat()), [0, along === ROWBOAT.bow ? 0.3 : -0.1, along]);
      deepest = Math.max(deepest, hill.under(normalize(keel)).radius - length(keel));
    }
  };
  row(BOTH, 46, 0, watch);
  assert.ok(metresAlong(boat().up) > 45, 'it never reached the hill');
  assert.ok(deepest < 0.1, `the hull sank ${deepest} m into the hill`);
  simulation.turnWings();
  row(NO_ROWING, 20, 0, watch);
  assert.ok(boat().aloft !== null && boat().aloft!.above < SAILING.leavesUnder);
  assert.ok(simulation.stepAboard(), 'one cannot step out over land');
  row(NO_ROWING, 14);
  assert.equal(simulation.isAboard(), false);
  assert.ok(boat().aloft?.isGrounded);
  const { up } = boat();
  row(NO_ROWING, 5);
  assert.ok(dot(up, boat().up) > 1 - 1e-12, 'it did not lie still');
});

test('it never rises through what hangs over it', () => {
  const underside = 7;
  const bridge = SEA + underside;
  const world: FloatWorld = {
    groundAt: (position) => ({ ...LAKE, under: () => ({ radius: length(position) + STEP_UP >= bridge ? bridge : SEA - 3 }) }),
    waterAt: () => undefined,
  };
  const { boat, row } = risen(LAKE, world);
  row(NO_ROWING, 25, 1);
  assert.ok(boat().radius + SAILING.crown < bridge, `it rose to ${boat().radius - SEA} m under a bridge at ${underside} m`);
});

test('a kept life finds the boat in the air where it was', () => {
  const { boating, boat, row } = risen(LAKE);
  row(BOTH, 8);
  const later = createBoating([{ up: UP, bow: BOW }], LAKE, []);
  later.resume(JSON.parse(JSON.stringify(boating.record())));
  assert.ok(later.isAloft());
  assert.ok(Math.abs(later.boats()[0]!.radius - boat().radius) < 1e-9);
});

test('on water too narrow to gather way a boat may rise after as long as on a lake', () => {
  const { simulation, row } = aboard(landRising((along) => (Math.abs(along) < 3.2 ? -1 : 1.5)));
  row(BOTH, SAILING.risesAfter + 0.5);
  assert.ok(simulation.turnWings(), 'the banks kept it from flying');
});

test('a hull that climbs throws more dust than one that hovers, and one on the ground none', () => {
  const lifts = (climb: number): number => thrustOf({ ...LEAVING_WATER, goal: 'free', climb });
  assert.ok(lifts(SAILING.climbs) > lifts(0) && lifts(0) > lifts(-SAILING.climbs));
  assert.equal(thrustOf({ ...LEAVING_WATER, goal: 'settle', isGrounded: true }), 0);
});
