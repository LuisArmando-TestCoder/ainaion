import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BodyPose, Joint } from '../src/engine/body/anatomy.ts';
import { REST_POSE } from '../src/engine/body/anatomy.ts';
import { JOINT_LIMITS, worstExcess } from '../src/engine/body/joint-limits.ts';
import { fastestJoint, flickeringJoints, heldSteady, JOINT_TOP_SPEED, topSpeedOf } from '../src/engine/body/joint-speeds.ts';
import { length, sub } from '../src/engine/math/vec3.ts';
import { clipBodyAt } from '../src/engine/anim/clip-body.ts';
import { targetPose } from '../src/engine/anim/gait.ts';
import { FIGURE_BONES } from '../src/engine/body/figure-rig.ts';
import { boneTransforms } from '../src/engine/body/skinning.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { PACES, type WalkerIntent } from '../src/engine/physics/walker.ts';
import { FLAT } from './support/terrains.ts';

const STEP = 1 / 60;
const FRAMES = 600;
const SECONDS = FRAMES * STEP;
const SPEED_SLACK = 1.001;
const GROUNDED_EXCESS = 1.5;
const AIRBORNE_ELBOW_EXCESS = 25;
const LEG_REVERSALS_A_SECOND = 4;
const BONE_DRIFT = 1e-9;
const LEGS = /^(hip|knee|ankle)[LR]$/;

interface Move {
  readonly name: string;
  readonly excess: number;
  readonly intent: (frame: number) => WalkerIntent;
}

const MOVES: readonly Move[] = [
  { name: 'walk', excess: GROUNDED_EXCESS, intent: () => ({ forward: PACES.walk, turn: 0 }) },
  { name: 'jog', excess: GROUNDED_EXCESS, intent: () => ({ forward: PACES.jog, turn: 0 }) },
  { name: 'sprint', excess: GROUNDED_EXCESS, intent: () => ({ forward: PACES.sprint, turn: 0 }) },
  { name: 'sharp turns', excess: GROUNDED_EXCESS, intent: (frame) => ({ forward: PACES.jog, turn: frame % 120 < 60 ? 2 : -2 }) },
  { name: 'stop and go', excess: GROUNDED_EXCESS, intent: (frame) => ({ forward: frame % 90 < 45 ? PACES.sprint : 0, turn: 0 }) },
  { name: 'backward', excess: GROUNDED_EXCESS, intent: () => ({ forward: -1, turn: 0.5 }) },
  { name: 'slide', excess: GROUNDED_EXCESS, intent: (frame) => ({ forward: PACES.sprint, turn: 0, slide: frame % 150 > 90 }) },
  { name: 'jump', excess: AIRBORNE_ELBOW_EXCESS, intent: (frame) => ({ forward: PACES.jog, turn: 0, jump: frame % 80 < 4 }) },
  { name: 'bullet jump', excess: AIRBORNE_ELBOW_EXCESS, intent: (frame) => ({ forward: PACES.sprint, turn: 0, slide: frame % 120 > 60 && frame % 120 < 80, jump: frame % 120 > 70 && frame % 120 < 74 }) },
];

function drawnPoses(move: Move): readonly BodyPose[] {
  const simulation = createSimulation(FLAT);
  return Array.from({ length: FRAMES }, (_, frame) => {
    simulation.step(move.intent(frame), STEP);
    return simulation.body();
  });
}

function reversalsByJoint(poses: readonly BodyPose[]): ReadonlyMap<Joint, number> {
  const counts = new Map<Joint, number>();
  poses.slice(2).forEach((third, index) => {
    flickeringJoints(poses[index]!, poses[index + 1]!, third, STEP).forEach((joint) => counts.set(joint, (counts.get(joint) ?? 0) + 1));
  });
  return counts;
}

test('every joint with an angle range also has a top speed', () => {
  JOINT_LIMITS.forEach((limit) => assert.ok(topSpeedOf(limit.pivot) > 0, `${limit.pivot} has no top speed`));
  assert.ok(Object.values(JOINT_TOP_SPEED).every((speed) => speed > 0));
});

test('the lock leaves a pose alone when nothing moves too fast', () => {
  const held = heldSteady(REST_POSE, REST_POSE, REST_POSE, STEP);
  Object.entries(REST_POSE).forEach(([joint, point]) => assert.ok(length(sub(held[joint as Joint], point)) < BONE_DRIFT, joint));
});

test('the lock keeps every bone its length while it holds a snap back', () => {
  const [from, to] = [targetPose(0.1, PACES.sprint), targetPose(0.6, PACES.sprint)];
  const held = heldSteady(from, from, to, STEP);
  JOINT_LIMITS.forEach((limit) => {
    const bone = (pose: BodyPose): number => length(sub(pose[limit.child], pose[limit.pivot]));
    assert.ok(Math.abs(bone(held) - bone(to)) < BONE_DRIFT, `${limit.pivot} to ${limit.child} changed length`);
  });
  const fastest = fastestJoint(from, held, STEP);
  assert.ok(fastest.degreesPerSecond <= fastest.top * SPEED_SLACK, `${fastest.pivot} turned at ${fastest.degreesPerSecond.toFixed(0)} degrees a second`);
});

MOVES.forEach((move) => {
  const poses = drawnPoses(move);

  test(`${move.name}: no drawn joint turns faster than its top speed`, () => {
    poses.slice(1).forEach((pose, frame) => {
      const fastest = fastestJoint(poses[frame]!, pose, STEP);
      assert.ok(fastest.degreesPerSecond <= fastest.top * SPEED_SLACK, `${fastest.pivot} turned at ${fastest.degreesPerSecond.toFixed(0)} of ${fastest.top} degrees a second at frame ${frame}`);
    });
  });

  test(`${move.name}: no drawn joint leaves its angle range`, () => {
    poses.forEach((pose, frame) => {
      const worst = worstExcess(pose);
      assert.ok(worst.degrees <= move.excess, `${worst.limit.pivot} is ${worst.degrees.toFixed(1)} degrees out of range at frame ${frame}`);
    });
  });

  test(`${move.name}: the spine, neck and arms never flicker and the legs only reverse with the stride`, () => {
    reversalsByJoint(poses).forEach((count, joint) => {
      const allowed = LEGS.test(joint) ? LEG_REVERSALS_A_SECOND * SECONDS : 0;
      assert.ok(count <= allowed, `${joint} reversed at speed ${count} times in ${SECONDS} seconds, allowed ${allowed}`);
    });
  });
});

test('the walk and sprint themselves have no flicker in the upper body', () => {
  [PACES.walk, PACES.sprint].forEach((pace) => {
    const simulation = createSimulation(FLAT);
    const targets = Array.from({ length: FRAMES }, () => {
      simulation.step({ forward: pace, turn: 0 }, STEP);
      return targetPose(simulation.walker().phase, simulation.walker().speed);
    });
    reversalsByJoint(targets.slice(FRAMES / 2)).forEach((count, joint) => assert.ok(LEGS.test(joint) || count === 0, `${joint} flickers ${count} times at pace ${pace}`));
  });
});

const ARM_BONES = ['elbowL', 'wristL', 'handL', 'elbowR', 'wristR', 'handR'] as const;
const RUN_CLIP_CYCLES_A_SECOND = 1.6;
const PHYSICS_MAY_ADD = 1.3;

function armBoneTurn(before: BodyPose, now: BodyPose): number {
  const [from, to] = [boneTransforms(before), boneTransforms(now)];
  return Math.max(
    ...ARM_BONES.map((bone) => {
      const index = FIGURE_BONES.indexOf(bone);
      const trace = to[index]!.rotation.reduce((sum, value, cell) => sum + value * from[index]!.rotation[cell]!, 0);
      return (Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * 180) / Math.PI;
    }),
  );
}

function fastestArmBoneTurnInTheRunClip(): number {
  const phases = Array.from({ length: 60 }, (_, frame) => (frame * RUN_CLIP_CYCLES_A_SECOND) / 60);
  return Math.max(...phases.map((phase) => armBoneTurn(clipBodyAt(phase, 1), clipBodyAt(phase + RUN_CLIP_CYCLES_A_SECOND / 60, 1)) * 60));
}

const ARM_BONE_TOP_TURN = fastestArmBoneTurnInTheRunClip() * PHYSICS_MAY_ADD;

function fastestArmBoneTurn(pace: number): number {
  const simulation = createSimulation({ under: () => ({ radius: 420 }) }, [0, 1, 0], [0, 0, 1]);
  let fastest = 0;
  let before = simulation.body();
  for (let frame = 0; frame < 600; frame++) {
    simulation.step({ forward: pace, turn: 0 }, 1 / 60);
    const now = simulation.body();
    if (frame > 120) fastest = Math.max(fastest, armBoneTurn(before, now) * 60);
    before = now;
  }
  return fastest;
}

test('the drawn arm and hand never flip over: no arm bone turns much faster than the fastest moment of the model\'s own run clip', () => {
  assert.ok(ARM_BONE_TOP_TURN > 1200 && ARM_BONE_TOP_TURN < 2000, `the run clip sets a limit of ${ARM_BONE_TOP_TURN.toFixed(0)} degrees a second`);
  for (const [name, pace] of Object.entries(PACES)) {
    const fastest = fastestArmBoneTurn(pace);
    assert.ok(fastest < ARM_BONE_TOP_TURN, `${name}: an arm bone turned at ${fastest.toFixed(0)} degrees a second`);
  }
});
