/** @central The hoverboard where there is stone overhead: whoever steps onto it in a cave stays on the floor that is there, and in a tunnel the ramp grows with the speed toward the size of the tunnel and never to it, so nobody is thrown from floor to roof. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { cross, distanceBetween, length, normalize, scale, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { createCaverns, createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { rideLandOf } from '../src/engine/physics/boarding.ts';
import { HOVER, NO_RIDER_ASK, type RideState, setOff, stepRide } from '../src/engine/physics/hover-ride.ts';
import { feltSurface, NOTHING_FELT } from '../src/engine/physics/skate-field.ts';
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

const AXIS = 900;
const TUNNEL = { wide: 7, winds: 9, every: 70 } as const;
const windsAt = ([, y, z]: Vec3): number => TUNNEL.winds * Math.sin((Math.atan2(z, y) * AXIS) / TUNNEL.every);
const fromAxis = (point: Vec3): number => Math.hypot(point[0] - windsAt(point), length(point) - AXIS);
const TUNNELLED: Ground = {
  under: (direction) => {
    const up = normalize(direction);
    const aside = up[0] * AXIS - windsAt(up);
    return { radius: AXIS + (Math.abs(aside) < TUNNEL.wide ? -Math.sqrt(TUNNEL.wide ** 2 - aside ** 2) : TUNNEL.wide) };
  },
  isSolid: (point) => fromAxis(point) > TUNNEL.wide,
  isOpenAir: () => false,
};

test('at any speed the ramp in a tunnel lies inside it, and grows with the speed without a leap', () => {
  const up = normalize([3, AXIS, 0]);
  const at = scale(up, TUNNELLED.under(up).radius + 0.5);
  const way = normalize(tangentPart([0.7, 0, 1], up));
  const { heightAt, roomOver, gravity } = rideLandOf(TUNNELLED, at);
  const heights = Array.from({ length: 400 }, (_, index) => feltSurface({ at, way, speed: index / 2, gravity, seconds: 60, upright: 1, heightAt, roomOver: roomOver! }, NOTHING_FELT).height);
  heights.forEach((height) => assert.ok(fromAxis(scale(up, height)) < TUNNEL.wide + 0.01 && height < AXIS + TUNNEL.wide / 2));
  heights.slice(1).forEach((height, index) => assert.ok(Math.abs(height - heights[index]!) < 0.4, `a leap of ${(height - heights[index]!).toFixed(2)} m at ${index / 2} m/s`));
});

test('under a roof lower than the rider the ride goes on, and every number stays a number', () => {
  const low: Ground = { under: () => ({ radius: AXIS }), isSolid: (point) => length(point) < AXIS || length(point) > AXIS + 2, isOpenAir: () => false };
  let state: RideState = setOff([0, AXIS + 0.4, 0], [0, 0, 1]);
  for (let second = 0; second < 4; second += STEP) state = stepRide(state, { ...NO_RIDER_ASK, throttle: 1, surges: true, steer: Math.sin(second) }, rideLandOf(low, state.at), STEP).state;
  assert.ok([...state.at, ...state.velocity, ...state.up].every(Number.isFinite) && length(state.velocity) > 5);
});

test('at the walls of a corridor the ride stays in it, and never takes the land over it for its floor', () => {
  const isInRoom = ([x]: Vec3): boolean => Math.abs(x) < 3;
  const corridor: Ground = {
    under: (at) => ({ radius: isInRoom(scale(normalize(at), AXIS)) ? AXIS : AXIS + 12 }),
    isSolid: (point) => length(point) < AXIS || (length(point) < AXIS + 12 && (!isInRoom(point) || length(point) > AXIS + 5)),
    isOpenAir: (point) => length(point) > AXIS + 12,
  };
  let state: RideState = setOff([0, AXIS + 0.4, 0], [0, 0, 1]);
  for (let second = 0; second < 12; second += STEP) {
    const steer = second % 3 < 1 ? 1 : second % 3 > 2 ? -1 : 0;
    const next = stepRide(state, { ...NO_RIDER_ASK, throttle: 1, surges: true, steer }, rideLandOf(corridor, state.at), STEP).state;
    assert.ok(!corridor.isSolid!(next.at), `in the stone after ${second.toFixed(2)} s`);
    assert.ok(distanceBetween(next.at, state.at) < 1, `jumped after ${second.toFixed(2)} s`);
    state = next;
  }
});

test('a ride through a winding tunnel at full speed, steering from wall to wall, is never thrown and never enters the rock', () => {
  let state: RideState = setOff([0, AXIS - TUNNEL.wide + 0.5, 0], [0, 0, 1], [0, 0, HOVER.paces.top]);
  for (let second = 0; second < 15; second += STEP) {
    const steer = second % 4 < 1 ? 0.3 : second % 4 > 3 ? -0.3 : 0;
    const { state: next, bails } = stepRide(state, { ...NO_RIDER_ASK, throttle: 1, surges: true, steer }, rideLandOf(TUNNELLED, state.at), STEP);
    assert.ok(!bails, `thrown off after ${second.toFixed(1)} s`);
    const jerk = distanceBetween(next.velocity, state.velocity) / STEP;
    assert.ok(jerk < 320, `${jerk.toFixed(0)} m/s2 after ${second.toFixed(1)} s`);
    assert.ok(fromAxis(next.at) < TUNNEL.wide, `${fromAxis(next.at).toFixed(1)} m from the middle after ${second.toFixed(1)} s`);
    state = next;
  }
  assert.ok(length(cross(normalize(state.at), [0, 1, 0])) * AXIS > 150, 'it gets on');
});
