import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { createFallenOaks, createRigidBodies, createWalker, type FallenOaks, type OakGround, type OakMotion, pushedByOak, type RigidBodies } from '../src/engine/physics/index.ts';
import { FALLEN_OAK, laidDown, logTopAt, type Lying } from '../src/engine/world/woodland/index.ts';

const RADIUS = 4767;
const UP: Vec3 = [0, 1, 0];
const STEP = 1 / 60;
const STILL: Vec3 = [0, 0, 0];
const metresEast = (up: Vec3): number => (up[0] / up[1]) * RADIUS;
const slope = (steep: number): OakGround => ({ groundAt: (up) => RADIUS + steep * metresEast(up), trunksNear: () => [] });
const spotAt = (east: number, north = 0): Vec3 => normalize([east, RADIUS, north]);
const lyingOn = ({ groundAt }: OakGround, heading: Vec3, caught = 0): Lying => laidDown(scale(UP, groundAt(UP)), heading, 1, caught, groundAt);

interface Wood {
  readonly oaks: FallenOaks;
  readonly rigid: RigidBodies;
  readonly lying: () => Lying;
  readonly laid: () => number;
  readonly stay: (up: Vec3, seconds: number) => void;
}

function woodOf(ground: OakGround, first: Lying): Wood {
  const [oak, rigid] = [{}, createRigidBodies()];
  let [lying, laid] = [first, 0];
  const oaks = createFallenOaks({ near: () => [oak], lieOf: () => lying, lay: (_, next) => { [lying, laid] = [next, laid + 1]; } }, ground);
  oaks.enter(rigid);
  const step = (up: Vec3): void => {
    oaks.act({ at: scale(up, ground.groundAt(up)), isLimp: false }, STEP);
    oaks.follow(rigid.step({ under: (direction) => ({ radius: ground.groundAt(direction) }) }, STEP));
  };
  return { oaks, rigid, lying: () => lying, laid: () => laid, stay: (up, seconds) => Array.from({ length: Math.round(seconds / STEP) }).forEach(() => step(up)) };
}

const after = (seconds: number, ground: OakGround, first: Lying): Wood => {
  const wood = woodOf(ground, first);
  wood.stay(spotAt(6), seconds);
  return wood;
};

test('a fallen oak that was caught comes down on the ground and lies still, as long as it was', () => {
  const ground = slope(0.1);
  const { oaks, lying } = after(4, ground, lyingOn(ground, [1, 0, 0], FALLEN_OAK.caught));
  const { middle, along, half, girth } = lying();
  assert.equal(oaks.awake(), 0);
  assert.ok(Math.abs(half - FALLEN_OAK.half) < 1e-9);
  [-1, 1].map((side) => add(middle, scale(along, side * half))).forEach((end) => {
    const gap = length(end) - ground.groundAt(normalize(end)) - girth;
    assert.ok(Math.abs(gap) < 0.03, `an end is ${gap.toFixed(3)} m off`);
  });
});

test('it holds on a gentle slope, slides down a steep one, and stops against a standing trunk', () => {
  const slidOn = (ground: OakGround): number => -metresEast(normalize(after(3, ground, lyingOn(ground, [0, 0, 1])).lying().middle));
  const steep = slope(0.95);
  const [gentle, free, stopped] = [slope(0.3), steep, { ...steep, trunksNear: () => [{ foot: scale(spotAt(-1.5), steep.groundAt(spotAt(-1.5))), radius: 0.3 }] }].map(slidOn) as [number, number, number];
  assert.ok(Math.abs(gentle) < 0.15, `${gentle}`);
  assert.ok(free > 1.5, `${free}`);
  assert.ok(stopped < free / 2 && stopped < 1.4, `${stopped}`);
});

test('it moves the being out of its way and carries it, and nothing the being does moves the oak', () => {
  const ground = slope(0.65);
  const lying = lyingOn(ground, [0, 0, 1]);
  const downhill = normalize([-1, -0.65, 0]);
  const oak: OakMotion = { lying, velocity: scale(downhill, 2), spin: STILL, shift: scale(downhill, 2 * STEP) };
  const beside = normalize(sub(normalize(lying.middle), scale([1, 0, 0], 0.4 / RADIUS)));
  const being = { ...createWalker(beside, [0, 0, 1], { under: (up) => ({ radius: ground.groundAt(up) }) }), grounded: true };
  const pushed = pushedByOak(being, oak, ground.groundAt);
  assert.ok(distanceBetween(pushed.position, being.position) > 0.1, 'the being stays in the way');
  assert.ok(metresEast(normalize(pushed.position)) < metresEast(beside), 'the being is pushed uphill, through the oak');
  const top = normalize(lying.middle);
  const rider = { ...being, position: scale(top, logTopAt(lying, top)) };
  assert.ok(dot(sub(pushedByOak(rider, oak, ground.groundAt).position, rider.position), oak.shift) > 0, 'the being is not carried');
});

test('an oak works only while the being is near, and never again once it lies', () => {
  const ground = slope(0.05);
  const { oaks, rigid, lying, laid, stay } = woodOf(ground, lyingOn(ground, [1, 0, 0], FALLEN_OAK.caught));
  stay(spotAt(60), 2);
  assert.equal(laid(), 0);
  stay(spotAt(6), 6);
  assert.ok(laid() > 5);
  assert.equal(oaks.awake(), 0);
  const [settled, before] = [lying(), laid()];
  stay(spotAt(6), 2);
  stay(spotAt(60), 1);
  assert.equal(rigid.awake(), 0);
  stay(spotAt(6), 2);
  assert.equal(laid(), before);
  assert.equal(lying(), settled);
  assert.ok(oaks.topAt(UP) > ground.groundAt(UP) + lying().girth);
  assert.equal(oaks.topAt(spotAt(0, 1)), Number.NEGATIVE_INFINITY);
});
