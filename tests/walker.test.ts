import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation, planetGround } from '../src/engine/physics/simulation.ts';
import { createWalker, STEP_UP, stepWalker, type Ground, type WalkerState } from '../src/engine/physics/walker.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { buildPlanet, groundUnder, solidAt } from '../src/engine/world/planet.ts';
import { createSight } from '../src/engine/world/voxel-sight.ts';
import { createVolume } from '../src/engine/world/voxel-volume.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const RADIUS = 100;
const EAST: Vec3 = [1, 0, 0];
const START: Vec3 = normalize([-0.02, 0, 1]);
const planet = buildPlanet(7);

function terrace(rise: number): Ground {
  return { under: (direction) => ({ radius: RADIUS + (direction[0] > 0 ? rise : 0) }) };
}

function walkEast(ground: Ground, frames: number, observe: (state: WalkerState) => void = () => {}): WalkerState {
  let walker = createWalker(START, EAST, ground);
  for (let i = 0; i < frames; i++) {
    walker = stepWalker(walker, { forward: 1, turn: 0 }, STEP, ground).state;
    observe(walker);
  }
  return walker;
}

const radiusOf = (state: WalkerState): number => Math.hypot(...state.position);

test('a wall taller than one step blocks the walker', () => {
  const walker = walkEast(terrace(STEP_UP + 0.5), 240);
  assert.ok(walker.blocked);
  assert.ok(walker.position[0] < 0);
});

test('the walker stays blocked for as long as it pushes at the wall', () => {
  const blockedSteps: boolean[] = [];
  walkEast(terrace(STEP_UP + 0.5), 300, (state) => blockedSteps.push(state.blocked));
  const firstBlocked = blockedSteps.indexOf(true);
  assert.ok(firstBlocked >= 0);
  assert.ok(blockedSteps.slice(firstBlocked).every(Boolean), 'blocking flickered');
});

test('a ledge lower than one step is climbed', () => {
  const walker = walkEast(terrace(STEP_UP - 0.1), 240);
  assert.ok(!walker.blocked);
  assert.ok(walker.position[0] > 0);
  assert.ok(Math.abs(radiusOf(walker) - (RADIUS + STEP_UP - 0.1)) < 1e-9);
});

test('walking off a cliff falls under gravity instead of teleporting down', () => {
  let airborne = 0;
  const walker = walkEast(terrace(-3), 300, (state) => {
    if (!state.grounded) airborne++;
  });
  assert.ok(airborne > 10, `only ${airborne} frames in the air`);
  assert.ok(walker.grounded);
  assert.ok(Math.abs(radiusOf(walker) - (RADIUS - 3)) < 1e-9);
});

test('on the planet the walker never sinks below the ground it stands on', () => {
  const simulation = createSimulation(planetGround(planet));
  const random = createRng(3);
  let intent = { forward: 1, turn: 0 };
  for (let i = 0; i < 60 * 120; i++) {
    if (i % 90 === 0) intent = { forward: random() * 1.6 - 0.4, turn: random() * 2 - 1 };
    simulation.step(intent, STEP);
    const walker = simulation.walker();
    const radius = radiusOf(walker);
    assert.ok(Number.isFinite(radius), 'walker position became non-finite');
    const ground = groundUnder(planet, normalize(walker.position));
    assert.ok(radius >= ground.radius - 1e-9, `walker at ${radius} below ground ${ground.radius}`);
  }
});

test('the same inputs replay to the same place', () => {
  const run = (): Vec3 => {
    const simulation = createSimulation(planetGround(planet));
    for (let i = 0; i < 600; i++) simulation.step({ forward: 1, turn: Math.sin(i / 50) }, STEP);
    return simulation.walker().position;
  };
  assert.deepEqual(run(), run());
});

test('the clearance ray stops at the ground and passes through open sky', () => {
  const up = normalize([0.3, 0.8, -0.5]);
  const sky = PLANET.radius + PLANET.terrainCeiling + 10;
  const high: Vec3 = scale(up, sky);
  const higher: Vec3 = scale(up, sky + 30);
  const core: Vec3 = [0, 0, 0];
  const sight = createSight(createVolume((point) => solidAt(planet, point)));
  assert.equal(sight.clearShare(high, higher), 1);
  const fraction = sight.clearShare(high, core);
  assert.ok(fraction > 0 && fraction < 1);
  const stop = sky * (1 - fraction);
  assert.ok(stop >= PLANET.radius - 0.3 && stop <= PLANET.radius + PLANET.terrainCeiling + 0.3, `ray stopped at radius ${stop}`);
});
