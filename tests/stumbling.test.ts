/** @central When a body loses its balance, and when it must not. Whoever stands or walks may be asked for anything and simply goes; whoever kneels or crouches and is asked for the opposite staggers, catches itself with steps and then does what was asked. TRIPS and STEADY say which is which. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carriedOver, difference } from '../src/engine/anim/carried-over.ts';
import { targetPose } from '../src/engine/anim/gait.ts';
import { BONES, JOINTS, PARENT, REST_POSE, type BodyPose } from '../src/engine/body/anatomy.ts';
import { JOINT_LIMITS, bentWithinRange, enforceLimits, hingeBend, rotateSubtree, worstExcess, type HingeLimit } from '../src/engine/body/joint-limits.ts';
import { distanceBetween, dot, length, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSemiRigid } from '../src/engine/physics/semi-rigid.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { droppedFrom, KEYS, TICK, type Key } from './support/interrupting.ts';
import { EAST, FLAT, ORIGIN, shapedTerrain } from './support/terrains.ts';

const SETTLES = 40;
const A_HAIR = 1e-3;
const farthestApart = (a: BodyPose, b: BodyPose): number => Math.max(...JOINTS.map((joint) => distanceBetween(a[joint], b[joint])));
const stepped = (simulation: Simulation, key: Key, frames: number): boolean => Array.from({ length: frames }, () => {
  simulation.step(KEYS[key], TICK);
  return simulation.stumbling.isStaggering();
}).some(Boolean);

const standing = (ground: Ground = FLAT): Simulation => {
  const simulation = createSimulation(ground, ORIGIN, EAST);
  stepped(simulation, 'rest', SETTLES);
  return simulation;
};

const slope = (degrees: number): Ground => shapedTerrain(({ east }) => Math.tan((degrees * Math.PI) / 180) * east);
const STEADY: readonly (readonly [string, readonly Key[], Ground])[] = [
  ['walking, stopping and turning about', ['walk', 'rest', 'back', 'walk', 'about', 'sprint', 'left', 'right', 'rest'], FLAT],
  ['running back and forth', ['sprint', 'back', 'sprint', 'back'], FLAT],
  ['climbing and turning on a slope of 30 degrees', ['walk', 'back', 'left', 'right', 'rest'], slope(30)],
  ['going down a slope of 30 degrees', ['walk', 'back', 'left', 'right', 'rest'], slope(-30)],
];

for (const [name, keys, ground] of STEADY) {
  test(`${name} never costs the balance`, () => {
    const simulation = standing(ground);
    keys.forEach((key) => assert.ok(!stepped(simulation, key, 50), `it staggers at ${key}`));
  });
}

const MIDST = 12;
const TRIPS: readonly Key[] = ['back', 'left', 'sprint'];

for (const key of TRIPS) {
  test(`asked for ${key} while it kneels from a high landing, the body staggers, catches itself and goes`, () => {
    const simulation = droppedFrom(14, 0);
    assert.ok(!stepped(simulation, 'rest', MIDST), 'it staggers though nothing was asked');
    assert.ok(simulation.walker().landing, 'it no longer kneels when the key comes');
    assert.ok(stepped(simulation, key, 40), 'it does not stagger');
    stepped(simulation, key, 90);
    assert.ok(!simulation.stumbling.isStaggering(), 'it never finds its balance again');
    assert.ok(!stepped(simulation, key, 120), 'the key it still holds trips it again');
    assert.ok(Math.sign(simulation.walker().speed) === Math.sign(KEYS[key].forward), 'it does not go where it was asked to');
  });
}

test('a landing nobody interrupts is stood through without a stagger', () => {
  [3, 5, 8, 14].forEach((height) => assert.ok(!stepped(droppedFrom(height, 0), 'rest', 150), `it staggers after ${height} m`));
});

const tripped = (ground: Ground = FLAT): Simulation => {
  const simulation = droppedFrom(14, 0, ground);
  stepped(simulation, 'rest', MIDST);
  for (let frame = 0; frame < 40 && !simulation.stumbling.isStaggering(); frame++) simulation.step(KEYS.back, TICK);
  assert.ok(simulation.stumbling.isStaggering());
  return simulation;
};

test('whoever staggers looks along the ground, stays on it and never leaps', () => {
  const simulation = tripped(slope(15));
  let last = simulation.walker().position;
  for (let frame = 0; frame < 60; frame++) {
    simulation.step(KEYS.back, TICK);
    const { position, forward } = simulation.walker();
    assert.ok(Math.abs(dot(forward, normalize(position))) < 1e-6 && Math.abs(length(forward) - 1) < 1e-6, 'its forward leaves the ground');
    assert.ok(distanceBetween(position, last) < 0.12, `it leaps ${distanceBetween(position, last).toFixed(2)} m`);
    last = position;
  }
});

test('a kept stagger goes on as it did', () => {
  const simulation = tripped();
  const restore = simulation.keep();
  const film = (): BodyPose[] => Array.from({ length: 30 }, () => {
    simulation.step(KEYS.back, TICK);
    return simulation.body();
  });
  const first = film();
  restore();
  film().forEach((pose, frame) => assert.ok(farthestApart(pose, first[frame]!) < A_HAIR, `it goes another way at frame ${frame}`));
});

test('the pull of a small world still lets the body catch itself', () => {
  const ground = { ...FLAT, pullAt: () => 4 };
  const simulation = droppedFrom(14, 0, ground);
  stepped(simulation, 'rest', MIDST);
  stepped(simulation, 'back', 240);
  assert.ok(!simulation.stumbling.isStaggering() && worstExcess(simulation.body()).degrees < 1);
});

const HANGING = BONES.filter(([a, b]) => PARENT[b] === a);
const kneeOf = JOINT_LIMITS.find((limit): limit is HingeLimit => limit.kind === 'hinge' && limit.pivot === 'kneeR')!;
const elbowOf = JOINT_LIMITS.find((limit): limit is HingeLimit => limit.kind === 'hinge' && limit.pivot === 'elbowR')!;

test('one pose is carried over into another from exactly where it was, and ends exactly in it', () => {
  const [from, to] = [targetPose(0.2, 5), targetPose(0.7, 1)];
  const apart = difference(from, to);
  assert.ok(farthestApart(carriedOver(to, apart, 1), from) < A_HAIR);
  assert.equal(carriedOver(to, apart, 0), to);
  let last = from;
  for (let share = 1; share >= 0; share -= 0.02) {
    const pose = carriedOver(to, apart, share);
    HANGING.forEach(([a, b]) => assert.ok(Math.abs(distanceBetween(pose[a], pose[b]) - distanceBetween(to[a], to[b])) < 1e-6, `the bone from ${a} to ${b} changes its length`));
    assert.ok(farthestApart(pose, last) < 0.08, `it leaps ${farthestApart(pose, last).toFixed(2)} m`);
    last = pose;
  }
});

test('muscles that hold firm hand back the very pose, and loose ones swing but come to rest in it', () => {
  const pose = bentWithinRange(REST_POSE);
  const limbs = createSemiRigid();
  assert.equal(limbs.swung(pose, 0, TICK), pose);
  const movedBy = (metres: number): BodyPose => Object.fromEntries(JOINTS.map((joint) => [joint, [pose[joint][0] + metres, pose[joint][1], pose[joint][2]] as Vec3])) as BodyPose;
  limbs.swung(pose, 1, TICK);
  let swung = 0;
  for (let frame = 0; frame < 240; frame++) {
    const wanted = movedBy(Math.min(frame, 15) * 0.05);
    const loose = limbs.swung(wanted, 1, TICK);
    swung = Math.max(swung, farthestApart(loose, wanted));
    assert.ok(worstExcess(loose).degrees < 0.5);
    if (frame === 239) assert.ok(farthestApart(loose, wanted) < 0.01, 'it never comes to rest');
  }
  assert.ok(swung > 0.05 && swung < 0.7, `it swings by ${swung.toFixed(2)} m`);
});

test('a joint folded past its range comes back to the end of its range and never over to the other', () => {
  [kneeOf, elbowOf].forEach((limit) => {
    const folded = { ...bentWithinRange(REST_POSE) };
    const axis = normalize(sub(folded.hipR, folded.hipL));
    const past = limit.max + 25;
    rotateSubtree(folded, limit.child, folded[limit.pivot], axis, (limit.sign * (past - hingeBend(folded, limit)!) * Math.PI) / 180);
    assert.ok(hingeBend(folded, limit)! > limit.max, `${limit.pivot} is not folded too far to begin with`);
    enforceLimits(folded);
    assert.ok(hingeBend(folded, limit)! > limit.max - 25, `${limit.pivot} snaps over to ${hingeBend(folded, limit)!.toFixed(0)} degrees`);
  });
});
