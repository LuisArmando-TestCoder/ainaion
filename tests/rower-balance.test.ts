/** @central A rower in a boat that heels brings the weight back over the seat with the whole body: nothing moves in a boat that lies level, the trunk comes over the other way, the hand on the high side goes out as a counterweight and comes back for its oar, and nowhere on the way does a joint jerk, pass its limit or come into another limb. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STILL, steerIntent } from '../src/app/steering.ts';
import { type Balanced, balancedRower, type HullFeel, SEATED_STILL } from '../src/engine/anim/rower-balance.ts';
import { type BodyPose, type Joint, JOINTS, SIDES } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { gapsTo } from '../src/engine/body/limbs-apart.ts';
import { distanceBetween, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createBoating, type OarCommands, rowerReach } from '../src/engine/physics/boating.ts';
import { mooredBoat } from '../src/engine/physics/rowboat.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const reach = rowerReach(mooredBoat({ up: [0, 0, 1], bow: [0, 1, 0] }));
const hull = (rolled: number, pitched = 0, rest: Partial<HullFeel> = {}): HullFeel => ({ up: normalize([rolled, 1, -pitched]), speedsUp: [0, 0, 0], gravity: 9.8, isDrifting: true, ...rest });

function ridden(seconds: number, feelAt: (t: number) => HullFeel): readonly Balanced[] {
  const steps: Balanced[] = [];
  for (let step = 0; step < seconds / STEP; step++) steps.push(balancedRower(steps.at(-1)?.balance ?? SEATED_STILL, reach, feelAt(step * STEP), STEP));
  return steps;
}

function jerkOf(poses: readonly BodyPose[]): number {
  const speeds = poses.slice(1).map((pose, index) => JOINTS.map((joint) => scale(sub(pose[joint], poses[index]![joint]), 1 / STEP)));
  return Math.max(...speeds.slice(1).flatMap((now, index) => now.map((speed, joint) => distanceBetween(speed, speeds[index]![joint]!) / STEP)));
}

const limbOf = (joint: Joint): readonly Joint[] => {
  const side = joint.at(-1) as 'L' | 'R';
  return joint.startsWith('knee') ? [`hip${side}`, `knee${side}`, `ankle${side}`] : [`shoulder${side}`, `elbow${side}`, `wrist${side}`];
};
const nearestLimbs = (pose: BodyPose): number => Math.min(...SIDES.flatMap((side) => ([[`elbow${side}`, 0.035], [`wrist${side}`, 0.026], [`knee${side}`, 0.05]] as const).flatMap(([joint, radius]) => gapsTo(pose, joint, radius, limbOf(joint)).map(({ gap }) => gap))));

test('in a boat that lies level the rower comes to rest with both hands on the oars', () => {
  const [late, last] = ridden(6, () => hull(0)).slice(-2) as [Balanced, Balanced];
  for (const joint of JOINTS) assert.ok(distanceBetween(late.reached.pose[joint], last.reached.pose[joint]) < 1e-5, `${joint} never rests`);
  assert.deepEqual([last.balance.frees.L.value, last.balance.frees.R.value], [0, 0]);
});

test('on a heeling boat the weight comes back toward the high side, and that side lets go of its oar', () => {
  for (const [rolled, high, low] of [[0.2, 'L', 'R'], [-0.2, 'R', 'L']] as const) {
    const { balance, shifts } = ridden(3, () => hull(rolled)).at(-1)!;
    assert.ok(shifts[0] * Math.sign(rolled) > 0.02, `the weight came over by ${shifts[0].toFixed(3)} m`);
    assert.ok(balance.frees[high].value > 0.5 && balance.frees[low].value < 0.01);
  }
});

test('whoever takes up the oars again has both hands on them within a second', () => {
  const held = ridden(3, (t) => hull(0.25, 0, { isDrifting: t < 2 })).at(-1)!;
  assert.ok(held.balance.frees.L.value < 0.05, `${held.balance.frees.L.value.toFixed(2)} of the hand is still off`);
});

const SEAS: readonly (readonly [string, (t: number) => HullFeel])[] = [
  ['rocked and slowly coming to rest', (t) => hull(0.18 * Math.sin(3.1 * t) * Math.exp(-t / 6))],
  ['thrown about', (t) => hull(0.35 * Math.sin(1.5 * t), 0.15 * Math.sin(2.1 * t))],
  ['knocked from the side', (t) => hull(0, 0, { speedsUp: t > 1 && t < 1.05 ? [15, 0, 0] : [0, 0, 0] })],
  ['knocked from ahead', (t) => hull(0, 0, { speedsUp: t > 1 && t < 1.05 ? [0, 0, -15] : [0, 0, 0] })],
  ['heeled, and rowed again', (t) => hull(0.3, 0, { isDrifting: t < 3 })],
];

for (const [how, feelAt] of SEAS) test(`${how}: no joint jerks or leaves its range, and no limb comes into another`, () => {
  const poses = ridden(7, feelAt).map(({ reached }) => reached.pose);
  assert.ok(jerkOf(poses) < 60, `a joint jerks at ${jerkOf(poses).toFixed(0)} m/s²`);
  const [worst, nearest] = [Math.max(...poses.map((pose) => worstExcess(pose).degrees)), Math.min(...poses.map(nearestLimbs))];
  assert.ok(worst < 25, `a joint is ${worst.toFixed(0)} degrees past its limit`);
  assert.ok(nearest > 0.02, `two limbs are ${(nearest * 1000).toFixed(0)} mm apart`);
});

test('after a hop aboard the boat and its rower come to rest together, and never rock each other up', () => {
  const sea = PLANET.radius + TERRAIN.seaLevel;
  const lake: Ground = { under: () => ({ radius: sea - 0.3 }), sea };
  const boating = createBoating([{ up: [0, 0, 1], bow: [0, 1, 0] }], lake, []);
  const heading: Vec3 = [1, 0, 0];
  const simulation = createSimulation(lake, normalize([-1.1, 0.2, sea]), heading, undefined, boating);
  const left: OarCommands = [{ pull: 0, hard: false, hold: false }, { pull: 0, hard: false, hold: false }];
  const rocksFor = (seconds: number): { readonly rolled: number; readonly jerk: number } => {
    const poses: BodyPose[] = [];
    let rolled = 0;
    for (let t = 0; t < seconds; t += STEP) {
      simulation.step({ ...steerIntent(STILL, heading, simulation.walker()), oars: left }, STEP);
      rolled = Math.max(rolled, Math.abs(boating.boats()[0]!.roll.at));
      poses.push(simulation.body());
    }
    return { rolled, jerk: jerkOf(poses) };
  };
  rocksFor(0.2);
  assert.ok(simulation.stepAboard());
  rocksFor(3);
  const [soon] = [rocksFor(5), rocksFor(20)];
  const late = rocksFor(10);
  assert.ok(late.rolled < 0.06 && late.rolled < soon.rolled + 0.02, `it rolls ${soon.rolled.toFixed(3)} and later ${late.rolled.toFixed(3)}`);
  assert.ok(soon.jerk < 80 && late.jerk < 10, `jerks of ${soon.jerk.toFixed(0)} and ${late.jerk.toFixed(0)} m/s²`);
});
