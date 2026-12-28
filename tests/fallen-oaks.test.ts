import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { atRest, createFallenOaks, createWalker, OAK_BODY, type OakGround, pushedByOak, stepOak } from '../src/engine/physics/index.ts';
import { FALLEN_OAK, laidDown, logTopAt, type Lying } from '../src/engine/world/woodland/index.ts';

const RADIUS = 4767;
const UP: Vec3 = [0, 1, 0];
const STEP = 1 / 60;
const metresEast = (up: Vec3): number => (up[0] / up[1]) * RADIUS;
const slope = (steep: number): OakGround => ({ groundAt: (up) => RADIUS + steep * metresEast(up), pullAt: () => GRAVITY, isBlocked: () => false });
const spotAt = (east: number, north = 0): Vec3 => normalize([east, RADIUS, north]);
const lyingOn = ({ groundAt }: OakGround, heading: Vec3, caught = 0): Lying => laidDown(scale(UP, groundAt(UP)), heading, 1, caught, groundAt);
const after = (seconds: number, ground: OakGround, lying: Lying) => Array.from({ length: Math.round(seconds / STEP) }).reduce<ReturnType<typeof atRest>>((motion) => stepOak(motion, ground, STEP), atRest(lying));

test('a fallen oak that was caught comes down on the ground and lies still, as long as it was', () => {
  const ground = slope(0.1);
  const { lying, stillFor } = after(4, ground, lyingOn(ground, [1, 0, 0], FALLEN_OAK.caught));
  assert.ok(stillFor > OAK_BODY.still.seconds, `still for ${stillFor.toFixed(2)} s`);
  assert.ok(Math.abs(lying.half - FALLEN_OAK.half) < 1e-9);
  const ends = [-1, 1].map((side) => add(lying.middle, scale(lying.along, side * lying.half)));
  ends.forEach((end) => assert.ok(Math.abs(length(end) - ground.groundAt(normalize(end)) - lying.girth) < 0.02));
});

test('it holds on a gentle slope, slides down a steep one, and stops against a standing trunk', () => {
  const slidOn = (ground: OakGround): number => -metresEast(normalize(after(3, ground, lyingOn(ground, [0, 0, 1])).lying.middle));
  assert.ok(Math.abs(slidOn(slope(0.3))) < 0.02, `${slidOn(slope(0.3))}`);
  assert.ok(slidOn(slope(0.65)) > 1.5, `${slidOn(slope(0.65))}`);
  assert.ok(slidOn({ ...slope(0.65), isBlocked: (up) => metresEast(up) < -1 }) < 1.2);
});

test('it moves the being out of its way and carries it, and nothing the being does moves the oak', () => {
  const ground = slope(0.65);
  const oak = after(1, ground, lyingOn(ground, [0, 0, 1]));
  const beside = normalize(sub(normalize(oak.lying.middle), scale([1, 0, 0], 0.4 / RADIUS)));
  const being = { ...createWalker(beside, [0, 0, 1], { under: (up) => ({ radius: ground.groundAt(up) }) }), grounded: true };
  const pushed = pushedByOak(being, oak, ground.groundAt);
  assert.ok(distanceBetween(pushed.position, being.position) > 0.1, 'the being stays in the way');
  assert.ok(metresEast(normalize(pushed.position)) < metresEast(beside), 'the being is pushed uphill, through the oak');
  const top = normalize(oak.lying.middle);
  const rider = { ...being, position: scale(top, logTopAt(oak.lying, top)) };
  assert.ok(dot(sub(pushedByOak(rider, oak, ground.groundAt).position, rider.position), oak.shift) > 0, 'the being is not carried');
});

test('an oak works only while the being is near, and never again once it lies', () => {
  const ground = slope(0.05);
  const oak = {};
  let [lying, laid] = [lyingOn(ground, [1, 0, 0], FALLEN_OAK.caught), 0];
  const oaks = createFallenOaks({ near: (position, metres) => (distanceBetween(position, lying.middle) < metres ? [oak] : []), lieOf: () => lying, lay: (_, next) => { [lying, laid] = [next, laid + 1]; } }, ground);
  const stay = (up: Vec3, seconds: number): void => Array.from({ length: seconds * 60 }).forEach(() => oaks.step(scale(up, ground.groundAt(up)), STEP));
  stay(spotAt(60), 2);
  assert.equal(laid, 0);
  stay(spotAt(6), 6);
  assert.ok(laid > 10);
  assert.equal(oaks.awake(), 0);
  const before = laid;
  stay(spotAt(6), 2);
  assert.equal(laid, before);
  assert.ok(oaks.topAt(UP) > ground.groundAt(UP) + lying.girth);
  assert.equal(oaks.topAt(spotAt(0, 1)), Number.NEGATIVE_INFINITY);
});
