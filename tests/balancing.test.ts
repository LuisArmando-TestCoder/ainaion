/** @central The being keeps its weight over its feet: how far the point the ground must push from strays from the feet it stands on, measured in the running simulation, and how the arms answer what the legs set turning. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { outsideOf, pushedFrom } from '../src/engine/mappings/rigging/index.ts';
import { BALANCE, createBalancing } from '../src/engine/physics/balancing.ts';
import { JOINTS, REST_POSE, SIDES, type BodyPose } from '../src/engine/body/anatomy.ts';
import { angularMomentum, massCentre } from '../src/engine/body/mass-centre.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { PACES, rightOf, upOf, type WalkerIntent, type WalkerState } from '../src/engine/physics/walker.ts';
import { add, distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { EAST, ORIGIN, shapedTerrain } from './support/terrains.ts';

const STEP = 1 / 60;
const SETTLES = 90;
const PUSH_SEEN_WITHIN = 0.06;
const TOE_DOWN = 0.06;
const FOOT_DOWN = 0.17;

type Shape = Parameters<typeof shapedTerrain>[0];

interface Scene {
  readonly name: string;
  readonly shape: Shape;
  readonly intent: (tick: number) => WalkerIntent;
  readonly ticks: number;
  readonly farthest: number;
}

const FLAT: Shape = () => 0;
const SCENES: readonly Scene[] = [
  { name: 'standing', shape: FLAT, intent: () => ({ forward: 0, turn: 0 }), ticks: 200, farthest: 0.02 },
  { name: 'standing across a slope', shape: ({ north }) => 0.4 * north, intent: () => ({ forward: 0, turn: 0 }), ticks: 200, farthest: 0.02 },
  { name: 'walking', shape: FLAT, intent: () => ({ forward: PACES.walk, turn: 0 }), ticks: 300, farthest: 0.12 },
  { name: 'walking across a slope', shape: ({ north }) => 0.4 * north, intent: () => ({ forward: PACES.walk, turn: 0 }), ticks: 300, farthest: 0.12 },
  { name: 'walking down a slope', shape: ({ east }) => -0.4 * east, intent: () => ({ forward: PACES.walk, turn: 0 }), ticks: 300, farthest: 0.16 },
  { name: 'running', shape: FLAT, intent: () => ({ forward: 2.2, turn: 0 }), ticks: 300, farthest: 0.29 },
  { name: 'running round a bend', shape: FLAT, intent: () => ({ forward: 2.4, turn: 1.2 }), ticks: 360, farthest: 0.45 },
  { name: 'sprinting and stopping', shape: FLAT, intent: (tick) => ({ forward: tick < 150 ? PACES.sprint : 0, turn: 0 }), ticks: 260, farthest: 0.36 },
];

const strayedWith = (scene: Scene, balancing = createBalancing()): number => {
  const ground = shapedTerrain(scene.shape);
  const simulation = createSimulation(ground, ORIGIN, EAST, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, balancing);
  const heights = (point: Vec3): number => length(point) - ground.under(normalize(point)).radius;
  let [was, velocity, push]: [Vec3 | undefined, Vec3 | undefined, Vec3] = [undefined, undefined, [0, 0, 0]];
  const strays: number[] = [];
  for (let tick = 0; tick < scene.ticks; tick++) {
    simulation.step(scene.intent(tick), STEP);
    const [body, walker] = [simulation.body(), simulation.walker()];
    const axes: readonly Vec3[] = [scale(rightOf(walker), -1), upOf(walker), walker.forward];
    const local = (vector: Vec3): Vec3 => axes.map((axis) => dot(vector, axis)) as unknown as Vec3;
    const centre = massCentre(body);
    const moving: Vec3 | undefined = was && scale(sub(centre, was), 1 / STEP);
    if (moving && velocity) push = mix(push, scale(sub(moving, velocity), 1 / STEP), 1 - Math.exp(-STEP / PUSH_SEEN_WITHIN));
    [was, velocity] = [centre, moving];
    const corners = SIDES.flatMap((side) => [
      ...(heights(body[`ankle${side}`]) < FOOT_DOWN ? [body[`ankle${side}`]] : []),
      ...(heights(body[`toe${side}`]) < TOE_DOWN ? [body[`toe${side}`]] : []),
    ]).map((point) => local(sub(point, walker.position)));
    if (tick < SETTLES || !walker.grounded || corners.length === 0) continue;
    strays.push(length(outsideOf(corners, pushedFrom(local(sub(centre, walker.position)), 0, local(push), [0, 0, 0], GRAVITY))));
  }
  return Math.sqrt(strays.reduce((sum, stray) => sum + stray ** 2, 0) / strays.length);
};

SCENES.forEach((scene) => test(`${scene.name}, the weight stays within ${scene.farthest} m of what bears it`, () => {
  const strayed = strayedWith(scene);
  assert.ok(strayed < scene.farthest, `it strayed ${strayed.toFixed(3)} m`);
}));

test('round a bend at a run he is much nearer balance than a body that does not mind it', () => {
  const bend = SCENES.find(({ name }) => name === 'running round a bend')!;
  const heedless = { ...createBalancing(), hold: (pose: BodyPose) => pose };
  assert.ok(strayedWith(bend) < strayedWith(bend, heedless) * 0.75);
});

const STANDING = createSimulation(shapedTerrain(FLAT), ORIGIN, EAST).walker();
const inWorld = (walker: WalkerState, pose: BodyPose): BodyPose => {
  const axes: readonly Vec3[] = [scale(rightOf(walker), -1), upOf(walker), walker.forward];
  return Object.fromEntries(JOINTS.map((joint) => [joint, axes.reduce((sum, axis, index) => add(sum, scale(axis, pose[joint][index]!)), walker.position)])) as BodyPose;
};
const twisting = (tick: number): BodyPose => {
  const swing = 0.12 * Math.sin(tick / 6);
  const legs = SIDES.flatMap((side) => (['knee', 'ankle', 'toe'] as const).map((part) => [`${part}${side}`, add(REST_POSE[`${part}${side}`], [0, 0, (side === 'L' ? swing : -swing) * (part === 'knee' ? 0.5 : 1)])] as const));
  return { ...REST_POSE, ...Object.fromEntries(legs) };
};
const footing = { ground: shapedTerrain(FLAT), borne: SIDES, isFooted: true };

test('what the legs set turning, the arms take up as a pair, one ahead and the other behind', () => {
  const balancing = createBalancing();
  let [left, right, own, held]: [number, number, number, number] = [0, 0, 0, 0];
  let before: readonly [BodyPose, BodyPose] | undefined;
  for (let tick = 0; tick < 240; tick++) {
    const pose = inWorld(STANDING, twisting(tick));
    const shown = balancing.hold(pose, STANDING, footing, STEP);
    const ahead = (side: 'L' | 'R'): number => dot(sub(shown[`wrist${side}`], pose[`wrist${side}`]), STANDING.forward);
    if (tick > 120 && before) {
      [left, right] = [Math.max(left, ahead('L') - ahead('R')), Math.max(right, ahead('R') - ahead('L'))];
      own += dot(angularMomentum(before[0], pose, STEP), upOf(STANDING)) ** 2;
      held += dot(angularMomentum(before[1], shown, STEP), upOf(STANDING)) ** 2;
    }
    before = [pose, shown];
  }
  assert.ok(left > 0.03 && right > 0.03, `the arms parted ${left.toFixed(3)} and ${right.toFixed(3)} m`);
  assert.ok(held < own, `the body turned with ${Math.sqrt(held / own).toFixed(2)} of what the legs gave it`);
});

test('an arm at work is left to it, and the other does more', () => {
  const swungWith = (isBusy: boolean): Readonly<Record<'L' | 'R', number>> => {
    const balancing = createBalancing();
    const swung = { L: 0, R: 0 };
    for (let tick = 0; tick < 240; tick++) {
      const pose = inWorld(STANDING, twisting(tick));
      const shown = balancing.hold(pose, STANDING, footing, STEP);
      balancing.armsAtWork([[pose, isBusy ? { ...pose, wristR: add(pose.wristR, scale(upOf(STANDING), 0.4)) } : pose]], STEP);
      if (tick > 120) SIDES.forEach((side) => (swung[side] = Math.max(swung[side], distanceBetween(sub(shown[`wrist${side}`], shown[`shoulder${side}`]), sub(pose[`wrist${side}`], pose[`shoulder${side}`])))));
    }
    return swung;
  };
  const [free, busy] = [swungWith(false), swungWith(true)];
  assert.ok(busy.R < free.R * 0.35, `the busy arm still swung ${busy.R.toFixed(3)} of ${free.R.toFixed(3)} m`);
  assert.ok(busy.L > free.L * 1.2, `the free arm swung ${busy.L.toFixed(3)} against ${free.L.toFixed(3)} m`);
});

test('the push of the ground comes from under a still weight, and from outside for one that is hurried', () => {
  assert.deepEqual(pushedFrom([0.1, 1, 0.2], 0, [0, 0, 0], [0, 0, 0], GRAVITY), [0.1, 0, 0.2]);
  assert.ok(pushedFrom([0, 1, 0], 0, [0, 0, 3], [0, 0, 0], GRAVITY)[2] < -0.3);
  const square: readonly Vec3[] = [[-0.1, 0, -0.1], [0.1, 0, -0.1], [0.1, 0, 0.1], [-0.1, 0, 0.1]];
  assert.equal(length(outsideOf(square, [0.05, 0, 0.02])), 0);
  assert.ok(Math.abs(outsideOf(square, [0.3, 0, 0])[0] - 0.2) < 1e-9);
  assert.ok(BALANCE.farthest.aside < 0.4);
});
