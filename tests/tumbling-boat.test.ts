/** @central Holds what happens when the rower leaps out of a flying boat: the being dives, the boat falls as weight with its oars in their locks, sounds where it strikes, fades out and lies at its berth again. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STILL, steerIntent } from '../src/app/steering.ts';
import { distanceBetween, dot, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { SAILING } from '../src/engine/physics/air-sailing.ts';
import { type Boating, createBoating, type OarCommands } from '../src/engine/physics/boating.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { acrossSign, BOAT_SIDES, placedPoint } from '../src/engine/physics/rowboat.ts';
import { rowsOf, type TumblingBoat } from '../src/engine/physics/tumbling-boat.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { OAR } from '../src/engine/world/rowboat.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const UP: Vec3 = [0, 0, 1];
const BOW: Vec3 = [0, 1, 0];
const LAKE: Ground = { under: () => ({ radius: SEA - 3 }), sea: SEA };
const BOTH: OarCommands = [{ pull: 1, hard: false, hold: false }, { pull: 1, hard: false, hold: false }];

interface Leapt {
  readonly simulation: Simulation;
  readonly boating: Boating;
  readonly step: (seconds: number, each?: () => void) => void;
}

function leaptFrom(height: number): Leapt {
  const boating = createBoating([{ up: UP, bow: BOW }], LAKE, []);
  const simulation = createSimulation(LAKE, normalize([1.4, 0, SEA]), BOW, undefined, boating);
  const run = (seconds: number, oars: OarCommands | undefined, climbs: number, each: () => void = () => undefined): void => {
    for (let t = 0; t < seconds; t += STEP) {
      simulation.step({ ...steerIntent(STILL, BOW, simulation.walker()), ...(oars && { oars }), climbs }, STEP);
      each();
    }
  };
  run(0.3, undefined, 0);
  simulation.stepAboard();
  run(14, undefined, 0);
  run(SAILING.risesAfter + 0.5, BOTH, 0);
  assert.ok(simulation.turnWings());
  while (boating.boats()[0]!.radius < SEA + height) run(0.5, BOTH, 1);
  assert.ok(simulation.stepAboard(), 'nobody could leap');
  return { simulation, boating, step: (seconds, each) => run(seconds, undefined, 0, each) };
}

test('a diver meets the water head first', () => {
  const { simulation, step } = leaptFrom(20);
  let headFirst = false;
  assert.ok(simulation.falling.isFalling() && !simulation.isAboard());
  step(4, () => {
    const { chest, pelvis } = simulation.body();
    if (simulation.falling.isFalling()) headFirst = dot(normalize(sub(chest, pelvis)), normalize(pelvis)) < -0.7;
  });
  assert.ok(headFirst);
  assert.ok(simulation.walker().position.every(Number.isFinite) && simulation.walker().swim > 0);
});

test('the empty boat falls with its oars in their locks, is heard, fades out and lies at its berth again', () => {
  const { simulation, boating, step } = leaptFrom(20);
  const kinds = new Set<string>();
  const apart = (boat: TumblingBoat): readonly number[] => {
    const [hull, ...oars] = rowsOf(boat);
    return boat.oars.map(({ lock }, oar) => (lock === null ? 0 : distanceBetween(oars[oar]!.at, placedPoint(hull!, [acrossSign(BOAT_SIDES[oar]!) * OAR.lockAcross, OAR.lockHeight, OAR.lockAlong]))));
  };
  step(20, () => {
    simulation.noises().forEach(({ kind }) => kinds.add(kind));
    boating.tumbling().forEach((boat) => assert.ok(Math.max(...apart(boat)) < 0.15, 'an oar left its lock'));
  });
  assert.ok(kinds.has('hull') || kinds.has('stroke'));
  assert.equal(boating.tumbling().length, 0);
  assert.equal(boating.boats()[0]!.aloft, null);
});
