import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dropLanding } from '../src/app/audio/water-voice.ts';
import { burstsFor, splashesAround } from '../src/app/audio/voices.ts';
import { SWIM } from '../src/engine/anim/index.ts';
import { bubbleHertz } from '../src/app/audio/bubbles.ts';
import { add, dot, hurried, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { CAVE_DRIPS, createCaveDrips, createCaverns, createSimulation, type Ground, swimming } from '../src/engine/physics/index.ts';
import { createRng } from '../src/engine/rng/index.ts';
import { CAVE_MOUTH, CAVE_ROCK, CAVE_SPACE, cavePools, caveSpace, CHAMBERS, layCaveFloorPatiently, planCave, planGallery, POOL_SHORE, poolDepthOf, shapeCave, type Spot } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const shape = shapeCave(planCave());
const { plan } = shape;
const floor = hurried(layCaveFloorPatiently(shape));
const land: Ground = { under: () => ({ radius: 1000 }), sea: 990 };
const foot: Vec3 = [0, 1000, 0];

function inPool(at: Spot, toward?: Spot) {
  const space = caveSpace({ foot, inward: [0, 0, 1] }, shape.bounds);
  const caverns = createCaverns(space, shape, planGallery());
  caverns.open(floor);
  const start = space.worldOf(at);
  return { space, caverns, simulation: createSimulation(land, start, toward ? normalize(sub(space.worldOf(toward), start)) : space.inward, undefined, undefined, undefined, undefined, caverns) };
}

const pools = cavePools(plan).filter(({ isFilm }) => !isFilm);

test('every pool of the caves is deep enough to swim in, and its shore can be walked', () => {
  assert.equal(pools.length, CHAMBERS.reduce((sum, look) => sum + look.pools.length, 0));
  for (const { at, radius } of pools) assert.ok(at[1] - shape.column(at[0], at[2])!.floor > SWIM.depth, `the pool of ${radius} m is too shallow`);
  for (const { at, radius } of pools) {
    for (let turn = 0; turn < 2 * Math.PI; turn += 0.1) {
      const rim = shape.column(at[0] + Math.cos(turn) * radius * POOL_SHORE, at[2] + Math.sin(turn) * radius * POOL_SHORE);
      assert.ok(!rim || rim.floor > at[1] - 0.05, `the pool of ${radius} m ends in the open air`);
    }
  }
  assert.ok(poolDepthOf(9.5) - CAVE_ROCK.waterBelowFloor > 2);
});

for (const { at, radius } of pools) {
  test(`in the pool of ${radius} m the being swims at the surface, goes on to the shore and walks out`, () => {
    const { simulation, space } = inPool([at[0], at[1] - 0.5, at[2]], plan.places[2]!.at);
    const waterY = at[1];
    for (let tick = 0; tick < 90; tick++) simulation.step({ forward: 0, turn: 0 }, STEP);
    assert.ok(swimming(simulation.walker()), 'it stands in deep water');
    const [, y] = space.localOf(simulation.walker().position);
    assert.ok(Math.abs(y - (waterY - SWIM.depth)) < 0.02, `it hangs ${(waterY - y).toFixed(2)} m under the surface`);
    assert.ok(simulation.limbsInWater().some(({ under }) => under > 0));
    assert.ok(simulation.ripples.at(simulation.seconds()).length > 0, 'the water does not stir');
    let hasStood = false;
    for (let tick = 0; tick < 60 * 40 && !hasStood; tick++) {
      simulation.step({ forward: 1, turn: 0 }, STEP);
      hasStood = simulation.walker().wading === 0 && !swimming(simulation.walker());
    }
    assert.ok(hasStood, 'it cannot leave the pool');
  });
}

test('away from the pools the rock of the caves stays dry, however low it lies', () => {
  for (const place of plan.places.filter(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.pools.length === 0 && CHAMBERS[chamber]!.film === 0)) {
    const { simulation } = inPool(place.at);
    for (let tick = 0; tick < 30; tick++) simulation.step({ forward: 0, turn: 0 }, STEP);
    assert.equal(simulation.walker().wading, 0);
  }
});

test('a drop falls from the roof as things fall and is heard, and seen on the water, where and when it lands', () => {
  const { at } = pools[1]!;
  const { simulation, space, caverns } = inPool([at[0], at[1] + 0.2, at[2] + 11]);
  let [heard, wet] = [0, 0];
  let lowest = new Map<string, number>();
  for (let tick = 0; tick < 60 * 40; tick++) {
    simulation.step({ forward: 0, turn: 0 }, STEP);
    for (const noise of simulation.noises().filter(({ kind }) => kind === 'drip')) {
      const [x, y, z] = space.localOf(noise.position);
      const last = lowest.get(`${x.toFixed(1)},${z.toFixed(1)}`);
      assert.ok(last !== undefined && last - y < 0.35 && last >= y - 1e-3, 'a drop was heard that was not seen to land');
      heard++;
      if (!noise.wet) continue;
      wet++;
      assert.ok(simulation.ripples.at(simulation.seconds()).some(({ position, born }) => born === simulation.ripples.at(simulation.seconds()).at(-1)!.born && dot(normalize(position), normalize(noise.position)) > 1 - 1e-12), 'no ring where the drop fell');
      assert.ok(pools.some((pool) => Math.abs(pool.at[1] - y) < 0.01));
    }
    const { rows, count } = caverns.falling(0)!;
    lowest = new Map(Array.from({ length: count }, (_, index) => [`${rows[index * 4]!.toFixed(1)},${rows[index * 4 + 2]!.toFixed(1)}`, rows[index * 4 + 1]!]));
  }
  assert.ok(wet > 10, `only ${wet} drops on the water`);
  assert.ok(heard < 40 * 4, `${heard} drops in 40 seconds is rain`);
});

test('no drop falls in the white rooms, and none is heard from their door', () => {
  const drips = createCaveDrips(plan, floor);
  const door: Spot = [plan.gallery[0], plan.gallery[1], plan.gallery[2]];
  for (let tick = 0; tick < 60 * 60; tick++) for (const { at, strength } of drips.step(door, STEP)) assert.ok(at[2] < door[2] && (strength === 0 || Math.hypot(at[0] - door[0], at[2] - door[2]) > 2));
  assert.ok(drips.falling(0).count <= CAVE_DRIPS.mostShown);
});

test('a drop on water sings the way a bubble does, and one on rock only ticks', () => {
  const random = createRng(3);
  for (let index = 0; index < 40; index++) {
    const { bubbles } = dropLanding(1, 2, random);
    assert.ok(bubbles.length >= 1 && bubbles.length <= 2);
    assert.ok(bubbles.every(({ radius, rise }) => bubbleHertz(radius) > 900 && bubbleHertz(radius) < 4500 && rise > 0));
  }
  const drop = { kind: 'drip', position: add(foot, scale(foot, 0)), strength: 1, own: false, ground: 'rock' } as const;
  assert.ok(splashesAround({ ...drop, wet: true, waterDepth: 1 }) && burstsFor({ ...drop, wet: true, waterDepth: 1 }).length === 0);
  assert.equal(burstsFor({ ...drop, wet: false, waterDepth: -1 }).length, 1);
  assert.ok(CAVE_MOUTH.arch.height > 0 && CAVE_SPACE.radius > 0);
});
