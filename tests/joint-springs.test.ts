/** @central The joints of the being give under its weight and come back: a fall folds the trunk, the head and the arms further the harder it is, no joint is ever driven past its range, every swing on the way back is smaller than the one before, and the body ends at the angles it rests at. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REST_POSE, type BodyPose, type Joint } from '../src/engine/body/anatomy.ts';
import { bendingRoom, worstExcess } from '../src/engine/body/joint-limits.ts';
import { cushioned } from '../src/engine/math/cushion.ts';
import { compressed, RELAXED, SPRING_CUSHION, stepJointSprings, type JointSprings } from '../src/engine/anim/joint-springs.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { EAST, ORIGIN, shapedTerrain } from './support/terrains.ts';

const STEP = 1 / 60;
const STANDS_BY = 60;
const BEARING = { share: 1, onFeet: 1, freeArms: 1 } as const;
const SPRUNG: readonly Joint[] = ['belly', 'neck', 'elbowL', 'elbowR'];
const EDGE_AHEAD = 3;

const bendAt = (pose: BodyPose, joint: Joint): number => bendingRoom(pose, joint).back;

interface Landing {
  readonly resting: BodyPose;
  readonly after: readonly BodyPose[];
}

function fallen(height: number): Landing {
  const simulation = createSimulation(shapedTerrain(({ east }) => (east < EDGE_AHEAD ? height : 0)), ORIGIN, EAST);
  for (let frame = 0; frame < STANDS_BY; frame++) simulation.step({ forward: 0, turn: 0 }, STEP);
  const resting = simulation.body();
  while (simulation.walker().grounded) simulation.step({ forward: 1, turn: 0 }, STEP);
  while (!simulation.walker().grounded) simulation.step({ forward: 0, turn: 0 }, STEP);
  const after = Array.from({ length: 240 }, () => {
    simulation.step({ forward: 0, turn: 0 }, STEP);
    return simulation.body();
  });
  return { resting, after };
}

function struckAt(speed: number): readonly JointSprings[] {
  const stopsWithin = 6;
  const load = speed / (stopsWithin * STEP) / GRAVITY;
  let springs = RELAXED;
  return Array.from({ length: 240 }, (_, frame) => {
    springs = stepJointSprings(springs, frame < stopsWithin ? load : 0, STEP);
    return springs;
  });
}

const LOW = fallen(0.7);
const HIGH = fallen(1.4);
const HARD = fallen(5);
const deepestOf = ({ after }: Landing, joint: Joint): number => Math.max(...after.map((pose) => bendAt(pose, joint)));

test('the harder the fall, the further the trunk and the elbows are pressed', () => {
  (['belly', 'elbowL', 'elbowR'] as const).forEach((joint) => {
    const [rest, low, high] = [bendAt(LOW.resting, joint), deepestOf(LOW, joint), deepestOf(HIGH, joint)];
    assert.ok(low > rest + 3, `${joint} gives only ${low - rest} degrees after a low fall`);
    assert.ok(high > low, `${joint} gives ${high} degrees after a high fall and ${low} after a low one`);
  });
});

test('no joint leaves its range, however high the fall', () => {
  [LOW, HIGH, HARD].forEach(({ after }) => after.forEach((pose) => assert.ok(worstExcess(pose).degrees < 1, `${worstExcess(pose).limit.pivot} is ${worstExcess(pose).degrees} degrees out of range`)));
});

test('after a fall every joint comes back to the angle it rests at', () => {
  [HIGH, HARD].forEach(({ after, resting }) =>
    SPRUNG.forEach((joint) => {
      const off = Math.abs(bendAt(after.at(-1)!, joint) - bendAt(resting, joint));
      assert.ok(off < 4, `${joint} ends ${off} degrees from its rest`);
    }),
  );
});

test('each swing on the way back is much smaller than the one before', () => {
  const bends = struckAt(5).map(({ bent }) => bent.spine.value[0]);
  const turns = bends.filter((bend, index) => index > 0 && index < bends.length - 1 && (bend - bends[index - 1]!) * (bends[index + 1]! - bend) < 0).map(Math.abs);
  assert.ok(turns.length >= 2);
  turns.slice(1).forEach((swing, index) => assert.ok(swing < turns[index]! * 0.35, `a swing of ${swing} follows one of ${turns[index]}`));
  assert.ok(Math.abs(bends.at(-1)!) < 0.01);
});

test('springs at rest leave a pose as it is, and springs pressed without end stay inside the range', () => {
  assert.deepEqual(compressed(REST_POSE, RELAXED, BEARING), REST_POSE);
  const heavy = { value: [1000, 0, 0], velocity: [0, 0, 0], input: [0, 0, 0] } as const;
  const pressed = compressed(REST_POSE, { ...RELAXED, bent: { spine: heavy, neck: heavy, shoulder: heavy, elbow: heavy } }, BEARING);
  assert.ok(worstExcess(pressed).degrees < 1, `${worstExcess(pressed).limit.pivot} is ${worstExcess(pressed).degrees} degrees out of range`);
});

test('a cushion gives freely at first, ever less near the end, and never past it', () => {
  const { degrees } = SPRING_CUSHION;
  const pressed = Array.from({ length: 200 }, (_, wish) => cushioned(wish, 50, degrees));
  assert.equal(pressed[20], 20);
  const gains = pressed.slice(1).map((value, index) => value - pressed[index]!);
  gains.slice(1).forEach((gain, index) => assert.ok(gain <= gains[index]! + 1e-9 && gain >= 0));
  assert.ok(pressed.at(-1)! <= 50);
  assert.equal(cushioned(-60, 50, degrees), -cushioned(60, 50, degrees));
});
