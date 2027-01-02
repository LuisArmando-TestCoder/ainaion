/** @central Whoever is thrown off a ride goes on with the speed it had, pushed further by how it was being quickened, head first, and crashes into what stands in front, however thin and however fast. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REST_POSE, JOINTS, type BodyPose } from '../src/engine/body/anatomy.ts';
import { add, distanceBetween, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { NO_INERTIA, thrownOn, felt, middleOfMass } from '../src/engine/physics/inertia.ts';
import { NO_RIDER_ASK } from '../src/engine/physics/hover-ride.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const R = PLANET.radius;
const AT = 60;
const standing = (ahead: number): BodyPose => Object.fromEntries(JOINTS.map((joint) => [joint, add(REST_POSE[joint], [0, R, ahead])])) as BodyPose;

function trunkOf(radius: number, isFence = false): Ground {
  const isIn = ([x, y, z]: Vec3): boolean => z > 0 && (isFence ? Math.abs(y * R - AT) < radius : Math.hypot(x * R, y * R - AT) < radius);
  return { under: (direction) => ({ radius: R + (isIn(direction) ? 6 : 0) }), beneathTrees: () => ({ radius: R }), wood: { isPost: isIn, holds: (point) => isIn(normalize(point)) && length(point) < R + 6 } };
}

const STEPS_ASIDE = 0.6;

function ridingToward(ground: Ground, until: (simulation: Simulation) => boolean): Simulation {
  const simulation = createSimulation(ground, normalize([STEPS_ASIDE, 0, R]), [0, 1, 0]);
  simulation.boarding.give();
  simulation.step({ forward: 0, turn: 0 }, STEP);
  simulation.turnRide();
  for (let second = 0; second < 8 && !until(simulation); second += STEP) simulation.step({ forward: 0, turn: 0, rider: { ...NO_RIDER_ASK, throttle: 1, surges: true } }, STEP);
  return simulation;
}

function farthestThrown(ground: Ground): number {
  const simulation = ridingToward(ground, (riding) => riding.body().pelvis[1] > AT - 6);
  simulation.sprawling.strike({ at: simulation.body().chest, way: [0, -1, 0], speed: 0.5, kilograms: 30, trips: 0.8 });
  let farthest = 0;
  for (let second = 0; second < 2.5; second += STEP) {
    simulation.step({ forward: 0, turn: 0 }, STEP);
    farthest = Math.max(farthest, simulation.body().pelvis[1]);
  }
  return farthest;
}

test('the push is along the quickening and grows with it, and the head goes first', () => {
  const thrownAfter = (quickens: number): BodyPose => {
    let inertia = NO_INERTIA;
    let [ahead, speed] = [0, 10];
    for (let step = 0; step < 60; step++) {
      speed += quickens * STEP;
      inertia = felt(inertia, standing(ahead), standing(ahead + speed * STEP), STEP);
      ahead += speed * STEP;
    }
    const stopped = felt(inertia, standing(ahead), standing(ahead), STEP);
    return thrownOn(stopped, inertia, standing(ahead), standing(ahead), 0, STEP);
  };
  const [steady, quick, quicker] = [0, 4, 8].map((quickens) => middleOfMass(thrownAfter(quickens))[2] - 10 - quickens) as [number, number, number];
  assert.ok(Math.abs(steady) < 0.1 && quick > 0.8 && Math.abs(quicker - 2 * quick) < 0.2, `${steady} ${quick} ${quicker}`);
  const thrown = thrownAfter(4);
  assert.ok(thrown.head[2] > thrown.pelvis[2] + 1 && thrown.ankleL[2] < thrown.pelvis[2] - 1);
});

test('at top speed the body flies on far over the open ground, and no trunk is too thin to stop it', () => {
  const open = farthestThrown({ under: () => ({ radius: R }) });
  assert.ok(open > AT + 12, `only ${open.toFixed(1)}`);
  for (const radius of [0.05, 0.12, 0.3]) assert.ok(farthestThrown(trunkOf(radius)) < AT + 3, `through a trunk ${radius} thick`);
});

test('a fence of trunks with no way round throws the rider into it, and the board stays behind', () => {
  const simulation = ridingToward(trunkOf(0.3, true), ({ sprawling }) => sprawling.isSprawling());
  assert.ok(simulation.sprawling.isSprawling() && simulation.boarding.stage() === 'away');
  assert.ok(distanceBetween(simulation.body().pelvis, scale(normalize([0, AT, R]), R)) < 4);
});
