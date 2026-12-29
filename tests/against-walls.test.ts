/** @central Running, walking or jumping into something he cannot simply walk over never makes the body flicker: no part of it leaps between two frames, no limb is lifted onto a wall, no foot asks for a pitch an ankle cannot give, and once he is stopped he stands still. Add new obstacles to OBSTACLES. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footLevels, GAIT } from '../src/engine/anim/gait.ts';
import { JOINTS, LIMB, type BodyPose, type Joint } from '../src/engine/body/anatomy.ts';
import { dot, length, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { plantAt } from '../src/engine/physics/turning.ts';
import { PACES, STEP_UP, STEP_UP_WHEN_BLOCKED, type Ground, type WalkerIntent, type WalkerState } from '../src/engine/physics/walker.ts';
import { roomAround } from '../src/engine/physics/walls.ts';
import { EAST, localOf, ORIGIN, shapedTerrain, type Local } from './support/terrains.ts';

const TICK = 1 / 60;
const SECONDS = 6;
const SETTLED_AFTER = 30;
const STANDS_AFTER = 30;
const MOST = { leap: 0.4, tremble: 0.01 } as const;

type Shape = (at: Local) => number;

const facingBy = (turn: number, shape: Shape): Shape => ({ east, north }) => shape({ east: east * Math.cos(turn) + north * Math.sin(turn), north: north * Math.cos(turn) - east * Math.sin(turn) });
const cliff = (foot: number, tall: number): Shape => ({ east }) => (east < 3 ? 0 : east < 3.35 ? foot : tall);

const OBSTACLES: Readonly<Record<string, Shape>> = {
  'a cliff with a low foot': cliff(0.4, 6),
  'the same cliff met at a slant': facingBy(0.6, cliff(0.4, 6)),
  'the same cliff met at a gentler slant': facingBy(0.55, cliff(0.4, 6)),
  'a bare cliff met at a slant': facingBy(-0.8, cliff(0, 6)),
  'a wall just too high to climb': cliff(0.3, 3.2),
  'a ledge he can step onto': cliff(0, 0.7),
  'a tall rock with a steep foot': ({ east }) => (east < 3 ? 0 : east < 3.45 ? (east - 3) * 3.6 : 5),
  'a slender spire': ({ east, north }) => 9 * Math.max(0, 1 - Math.hypot(east - 4, north - 0.2)),
  'a boulder': ({ east, north }) => 1.4 * Math.sqrt(Math.max(0, 1 - ((east - 5) ** 2 + (north - 0.4) ** 2) / 4)),
};

const WAYS: Readonly<Record<string, (tick: number) => WalkerIntent>> = {
  walking: () => ({ forward: PACES.walk, turn: 0 }),
  sprinting: () => ({ forward: PACES.sprint, turn: 0 }),
  'jumping again and again': (tick) => ({ forward: PACES.jog, turn: 0, jump: tick % 45 < 4 }),
};

interface Frame {
  readonly body: BodyPose;
  readonly walker: WalkerState;
}

function filmed(ground: Ground, intentAt: (tick: number) => WalkerIntent): readonly Frame[] {
  const simulation = createSimulation(ground, ORIGIN, EAST);
  return Array.from({ length: SECONDS / TICK }, (_, tick) => {
    simulation.step(intentAt(tick), TICK);
    return { body: simulation.body(), walker: simulation.walker() };
  });
}

type JointMove = (joint: Joint) => Vec3;

const movedInTheWorld = (before: Frame, after: Frame): JointMove => (joint) => sub(after.body[joint], before.body[joint]);
const movedBesideHim = (before: Frame, after: Frame): JointMove => (joint) => sub(movedInTheWorld(before, after)(joint), sub(after.walker.position, before.walker.position));

function farthestLeap(before: Frame, after: Frame): { readonly joint: Joint; readonly metres: number } {
  const [inTheWorld, besideHim] = [movedInTheWorld(before, after), movedBesideHim(before, after)];
  return JOINTS.map((joint) => ({ joint, metres: Math.min(length(inTheWorld(joint)), length(besideHim(joint))) })).reduce((worst, next) => (next.metres > worst.metres ? next : worst));
}

function trembling(first: Frame, second: Frame, third: Frame): readonly Joint[] {
  const [there, back] = [movedInTheWorld(first, second), movedInTheWorld(second, third)];
  return JOINTS.filter((joint) => length(there(joint)) > MOST.tremble && length(back(joint)) > MOST.tremble && dot(there(joint), back(joint)) < 0);
}

for (const [obstacle, shape] of Object.entries(OBSTACLES)) {
  for (const [way, intentAt] of Object.entries(WAYS)) {
    test(`${way} into ${obstacle}: no part of the body leaps, and it stands still once stopped`, () => {
      const ground = shapedTerrain(shape);
      const frames = filmed(ground, intentAt);
      assert.ok(localOf(frames.at(-1)!.walker.position).east > 1.5, 'he never got there');
      let stopped = 0;
      frames.slice(SETTLED_AFTER).forEach((frame, index) => {
        const [first, second] = [frames[index + SETTLED_AFTER - 2]!, frames[index + SETTLED_AFTER - 1]!];
        stopped = frame.walker.blocked && frame.walker.grounded ? stopped + 1 : 0;
        const { joint, metres } = farthestLeap(second, frame);
        assert.ok(metres < MOST.leap, `the ${joint} leapt ${(metres * 100).toFixed(0)} cm in frame ${index + SETTLED_AFTER}`);
        if (stopped > STANDS_AFTER) assert.deepEqual(trembling(first, second, frame), [], `trembling ${stopped} frames after he was stopped`);
      });
    });
  }
}

test('a foot is only planted at a pitch an ankle can give, whatever it stands across', () => {
  const steepest = LIMB.footReach * GAIT.steepestFoot + 1e-9;
  for (let rise = -2; rise <= 2; rise += 0.05) {
    const { heel, toe } = footLevels(0, rise);
    assert.ok(Math.abs(toe - heel) <= steepest && heel >= 0 && toe >= rise, `a rise of ${rise.toFixed(2)}`);
    const across = shapedTerrain(({ east }) => (east > 0.05 ? rise : 0));
    const planted = plantAt(across, scaledTo(ORIGIN, across), EAST);
    const up = normalize(planted.ankle);
    assert.ok(Math.abs(dot(sub(planted.toe, planted.ankle), up)) < steepest + LIMB.ankleHeight, `planted across ${rise.toFixed(2)}`);
  }
});

const scaledTo = (direction: Vec3, ground: Ground): Vec3 => direction.map((part) => part * ground.under(direction).radius) as unknown as Vec3;

test('what counts as a wall is told from where he stands, and in the air from the ground below him', () => {
  const ground = shapedTerrain(cliff(STEP_UP - 0.05, STEP_UP + 0.05));
  const position = scaledTo(ORIGIN, ground);
  const above = position.map((part) => part * (1 + 1 / length(position))) as unknown as Vec3;
  for (const state of [{ position, grounded: true, blocked: false }, { position: above, grounded: false, blocked: false }]) {
    const { isWall } = roomAround(ground, { ...state, forward: EAST });
    assert.equal(isWall(ORIGIN, length(position) + STEP_UP - 0.05), false);
    assert.equal(isWall(ORIGIN, length(position) + STEP_UP + 0.05), true);
  }
});

test('once something stops him, his feet no longer reach for the top of it', () => {
  const ground = shapedTerrain(cliff(STEP_UP_WHEN_BLOCKED - 0.05, STEP_UP_WHEN_BLOCKED + 0.05));
  const position = scaledTo(ORIGIN, ground);
  const rise = STEP_UP_WHEN_BLOCKED + 0.05;
  assert.equal(roomAround(ground, { position, forward: EAST, grounded: true, blocked: false }).isWall(ORIGIN, length(position) + rise), false);
  assert.equal(roomAround(ground, { position, forward: EAST, grounded: true, blocked: true }).isWall(ORIGIN, length(position) + rise), true);
});
