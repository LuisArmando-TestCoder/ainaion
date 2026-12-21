import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STILL, steerIntent, type MoveCommand } from '../src/app/steering.ts';
import { SWIM } from '../src/engine/anim/swim.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { createSandFeed, type Wader } from '../src/engine/physics/sand-feed.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { swimming, WADING_DRAG, WALK_SPEED, type Ground } from '../src/engine/physics/walker.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const START: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const AHEAD: MoveCommand = { ...STILL, ahead: 1 };
const SHORE_METRES = 6;
const pool = (depth: number): Ground => ({ under: () => ({ radius: SEA - depth }), sea: SEA });
const beach: Ground = { under: (direction) => ({ radius: SEA + 1 - Math.max(0, Math.min(4, (direction[0] * SEA - SHORE_METRES) * 0.5)) }), sea: SEA };
const heightOf = (point: Vec3): number => Math.hypot(...point);

function drive(simulation: Simulation, command: MoveCommand, seconds: number): void {
  for (let t = 0; t < seconds; t += STEP) simulation.step(steerIntent(command, EAST, simulation.walker()), STEP);
}

test('in deep water the being floats and swims slowly, head above the surface, leaving no footprints', () => {
  const simulation = createSimulation(pool(5), START, EAST);
  drive(simulation, AHEAD, 2);
  const printsOnceAfloat = simulation.footprints.count();
  drive(simulation, AHEAD, 4);
  const walker = simulation.walker();
  assert.ok(swimming(walker));
  assert.ok(Math.abs(heightOf(walker.position) - (SEA - SWIM.depth)) < 1e-6);
  assert.ok(walker.speed > SWIM.speed * 0.8 && walker.speed <= SWIM.speed + 1e-9);
  assert.ok(heightOf(simulation.body().head) > SEA, 'the head is under water');
  assert.ok(heightOf(simulation.body().pelvis) < SEA, 'the hips are out of the water');
  assert.equal(simulation.footprints.count(), printsOnceAfloat);
});

test('the swimming body lies forward along the water with joints in range through whole strokes', () => {
  const simulation = createSimulation(pool(5), START, EAST);
  drive(simulation, AHEAD, 4);
  let worst = 0;
  let splashes = 0;
  for (let i = 0; i < 240; i++) {
    simulation.step(steerIntent(AHEAD, EAST, simulation.walker()), STEP);
    worst = Math.max(worst, worstExcess(simulation.body()).degrees);
    splashes += simulation.noises().filter((noise) => noise.wet && noise.own).length;
  }
  const body = simulation.body();
  assert.ok(heightOf(body.chest) - heightOf(body.pelvis) < 0.35, 'the trunk is still upright');
  assert.ok(splashes >= 4 && splashes <= 10, `${splashes} splashes in four seconds`);
  assert.ok(worst < 12, `a joint went ${worst.toFixed(1)} degrees past its range`);
});

test('treading water keeps the being afloat when it stops', () => {
  const simulation = createSimulation(pool(5), START, EAST);
  drive(simulation, AHEAD, 3);
  drive(simulation, STILL, 3);
  assert.ok(swimming(simulation.walker()));
  assert.ok(heightOf(simulation.body().head) > SEA);
});

test('wading slows the being, and walking down a beach turns into swimming and back again', () => {
  const shallow = createSimulation(pool(SWIM.depth / 2), START, EAST);
  drive(shallow, AHEAD, 4);
  assert.ok(!swimming(shallow.walker()));
  assert.ok(Math.abs(shallow.walker().speed - WALK_SPEED * 1.7 * (1 - WADING_DRAG / 2)) < 0.05);
  const simulation = createSimulation(beach, START, EAST);
  drive(simulation, AHEAD, 14);
  assert.ok(swimming(simulation.walker()), 'the being never started swimming');
  drive(simulation, { ...STILL, ahead: -1 }, 16);
  assert.ok(!swimming(simulation.walker()), 'the being never came back out');
  assert.equal(simulation.walker().swim, 0);
});

test('a swimmer ploughs no trench in the sand below', () => {
  const feed = createSandFeed();
  const swimmer = (x: number): Wader => ({ position: [x, 0, SEA], slide: 0, swim: 1, wading: 1, feet: [{ side: 'L', position: [x, 0, SEA - 1], lift: 0 }] });
  feed.next(swimmer(0), [], 0, 0);
  assert.equal(feed.next(swimmer(0.05), [], 0, 1).furrows.length, 0);
});
