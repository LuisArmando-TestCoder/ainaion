import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { add, distanceBetween, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createAfloat, createRigidBodies, type Ground, hullPlaced, letFall, mooredBoat, type RigidBodies, SEA_AFLOAT } from '../src/engine/physics/index.ts';

const STEP = 1 / 60;
const HERE: Vec3 = [0, SEA_AFLOAT, 0];
const SEA: Ground = { under: () => ({ radius: SEA_AFLOAT - 6 }), sea: SEA_AFLOAT };
const boatAt = (x: number, velocity: Vec3 = [0, 0, 0]) => ({ ...mooredBoat({ up: normalize([x, SEA_AFLOAT, 0]), bow: [0, 0, 1] }), velocity });
type Boat = ReturnType<typeof boatAt>;

function float(rigid: RigidBodies, first: readonly Boat[], seconds: number): readonly Boat[] {
  const afloat = createAfloat();
  return Array.from({ length: seconds / STEP }).reduce<readonly Boat[]>((boats) => {
    afloat.put(rigid, boats.map((boat) => ({ boat, aboardKilograms: 0, gravity: GRAVITY })), HERE);
    rigid.step(SEA, STEP);
    return boats.map((boat, index) => {
      const pushed = afloat.pushed(rigid, index, boat) ?? boat;
      return { ...pushed, up: normalize(add(scale(pushed.up, pushed.radius), scale(pushed.velocity, STEP))) };
    });
  }, first);
}

test('a boat that nothing touches keeps its way', () => {
  const [boat] = float(createRigidBodies(), [boatAt(0, [1, 0, 0])], 2);
  assert.deepEqual(boat!.velocity, [1, 0, 0]);
});

test('a boat that runs into another shoves it on and loses way', () => {
  const [one, other] = float(createRigidBodies(), [boatAt(-3, [2, 0, 0]), boatAt(0)], 3);
  assert.ok(other!.velocity[0] > 0.5, `the other goes at ${other!.velocity[0]}`);
  assert.ok(one!.velocity[0] < 1.5 && one!.velocity[0] <= other!.velocity[0] + 0.05, `the first goes at ${one!.velocity[0]}`);
});

test('an empty boat that falls beside a moored one knocks it aside', () => {
  const rigid = createRigidBodies();
  const hull = { ...hullPlaced(boatAt(0.5)), at: add(HERE, [0.5, 5, 0]) };
  const fallen = letFall({ hull, oars: [], velocity: [0, 0, 0], spin: [0, 0, 0], shove: { at: hull.at, impulse: [0, 0, 0] } }, rigid);
  const [boat] = float(rigid, [boatAt(0)], 2);
  assert.ok(length(boat!.velocity) > 0.2, `it goes at ${length(boat!.velocity)}`);
  assert.ok(distanceBetween(rigid.motion(fallen.hull.body).at, hull.at) > 1);
});
