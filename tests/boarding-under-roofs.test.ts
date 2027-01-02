/** @central The hoverboard where there is stone overhead: whoever steps onto it in a cave stays on the floor that is there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { normalize, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { createCaverns, createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { NO_RIDER_ASK } from '../src/engine/physics/hover-ride.ts';
import { caveSiteNear, caveSpace, FIRST_HOME, layCaveFloorPatiently, planCave, planGallery, PLANET, shapeCave, wayPoints } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const plan = planCave();
const shape = shapeCave(plan);
const space = caveSpace(caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, mountains: [], rockAt: () => 0, isFree: () => true }), shape.bounds);
const forest: Ground = { under: () => ({ radius: PLANET.radius }), beneathTrees: () => ({ radius: PLANET.radius }), wood: { isPost: () => true, holds: () => false }, sea: 0 };

const isInside = ([x, , z]: Vec3): boolean => z > 4 && shape.column(x, z) !== undefined;
const gallery: Vec3[] = [6, 20].map((deep) => [plan.gallery[0], plan.gallery[1], plan.gallery[2] + deep]);

test('whoever steps onto the board in the caves stays on the floor that is there, in every hall and in the gallery', () => {
  const caverns = createCaverns(space, shape, planGallery());
  caverns.open(hurried(layCaveFloorPatiently(shape)));
  const places = [...wayPoints(plan).filter(isInside).filter((_, index) => index % 6 === 0), ...gallery];
  assert.ok(places.length > 5);
  for (const [x, , z] of places) {
    const at = caverns.placeAt([x, z])!;
    const simulation = createSimulation(forest, at, normalize(tangentPart(space.inward, normalize(at))), undefined, undefined, undefined, undefined, caverns);
    simulation.boarding.give();
    const run = (seconds: number, throttle = 0): void => {
      for (let second = 0; second < seconds; second += STEP) {
        simulation.step({ forward: 0, turn: 0, rider: { ...NO_RIDER_ASK, throttle } }, STEP);
        const [, high] = space.localOf(simulation.walker().position);
        const [hereX, , hereZ] = space.localOf(simulation.walker().position);
        const floor = space.localOf(caverns.placeAt([hereX, hereZ])!)[1];
        assert.ok(high > floor - 0.5 && high < floor + 3, `at ${x.toFixed(0)}, ${z.toFixed(0)} the rider is ${(high - floor).toFixed(1)} m over the floor`);
      }
    };
    run(0.5);
    simulation.turnRide();
    run(2.5);
    assert.ok(simulation.boarding.now(), `nobody rides at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    simulation.turnRide();
    run(2.5);
  }
});
