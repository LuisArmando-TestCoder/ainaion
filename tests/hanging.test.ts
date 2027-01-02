/** @central An edge above the being is climbed with weight and hands: he catches it, hangs below it on nearly straight arms, waits there as long as he likes, lets go when he wants to, and gets up by pulling, pressing on the top, setting one foot and then the other. The weight never jumps, the hands stay on the edge until a foot carries him, nothing goes into the rock and no joint leaves its range. */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { HoldStage } from '../src/engine/anim/hanging.ts';
import { JOINTS, type Side, SIDES, type BodyPose } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { distanceBetween, length, normalize } from '../src/engine/math/vec3.ts';
import { caught, EFFORTS, HANG, stepHold, type Hold } from '../src/engine/physics/hanging.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { type WalkerIntent } from '../src/engine/physics/walker.ts';
import { EAST, ORIGIN, shapedTerrain, type Local } from './support/terrains.ts';

const TICK = 1 / 60;
const FLOOR = shapedTerrain(() => 0).under(normalize(ORIGIN)).radius;
const LONG = 420;
const CLIMBS = [1.45, 1.75, 2.1, 2.6] as const;
const cliff = (height: number) => shapedTerrain(({ east }: Local) => (east < 1.5 ? 0 : height));
const heightOf = (simulation: Simulation): number => length(simulation.walker().position) - FLOOR;

interface Seen {
  readonly simulation: Simulation;
  readonly stage: HoldStage | undefined;
  readonly tick: number;
}

function towardACliff(height: number, wants: (seen: Seen) => WalkerIntent, seen: (each: Seen) => boolean | undefined): Simulation {
  const simulation = createSimulation(cliff(height), ORIGIN, EAST);
  for (let tick = 0; tick < LONG; tick++) {
    const stage = simulation.walker().hold?.stage;
    simulation.step(wants({ simulation, stage, tick }), TICK);
    if (seen({ simulation, stage: simulation.walker().hold?.stage, tick }) === true) break;
  }
  return simulation;
}

const climbing = ({ stage, tick }: Seen): WalkerIntent => ({ forward: 1, turn: 0, jump: stage === undefined && tick >= 70 && tick % 40 < 6 });
const waiting = (each: Seen): WalkerIntent => (each.stage === undefined ? climbing(each) : { forward: 0, turn: 0 });
const isOnTop = (simulation: Simulation, height: number): boolean => simulation.walker().grounded && heightOf(simulation) > height - 0.05;

for (const height of CLIMBS) {
  test(`he gets up on an edge ${height} m high, through every effort in its order`, () => {
    const stages: HoldStage[] = [];
    const simulation = towardACliff(height, climbing, ({ simulation: now, stage }) => {
      if (stage !== undefined && stages.at(-1) !== stage) stages.push(stage);
      return isOnTop(now, height);
    });
    assert.ok(isOnTop(simulation, height), `he ended ${heightOf(simulation).toFixed(2)} m up`);
    assert.deepEqual(stages.filter((stage) => stage !== 'hanging'), EFFORTS.map(({ stage }) => stage));
  });

  test(`getting up ${height} m, nothing goes into the rock, no joint leaves its range and nothing leaps`, () => {
    const ground = cliff(height);
    let was: BodyPose | undefined;
    towardACliff(height, climbing, ({ simulation, stage, tick }) => {
      const body = simulation.body();
      if (stage !== undefined) {
        const { limit, degrees } = worstExcess(body);
        assert.ok(degrees < 8, `at tick ${tick}, ${stage}, ${limit.pivot} was ${degrees.toFixed(1)} degrees out of range`);
        JOINTS.forEach((joint) => {
          const sunk = ground.under(normalize(body[joint])).radius - length(body[joint]);
          assert.ok(sunk < 0.01, `at tick ${tick}, ${stage}, ${joint} was ${sunk.toFixed(2)} m inside`);
          const moved = was ? distanceBetween(body[joint], was[joint]) : 0;
          assert.ok(moved < 0.26, `at tick ${tick}, ${stage}, ${joint} leapt ${moved.toFixed(2)} m`);
        });
      }
      was = body;
      return isOnTop(simulation, height);
    });
  });
}

test('while he hangs and waits, his weight comes to rest below the edge and his hands stay on it', () => {
  const height = 2.6;
  const simulation = towardACliff(height, waiting, () => false);
  const { hold } = simulation.walker();
  assert.equal(hold?.stage, 'hanging');
  assert.ok(hold.weight.up < -HANG.arms.length * 0.9, `his weight was ${(-hold.weight.up).toFixed(2)} m below the edge`);
  assert.ok(Math.hypot(hold.weight.upSpeed, hold.weight.aheadSpeed) < 0.02);
  SIDES.forEach((side) => assert.ok(distanceBetween(simulation.body()[`wrist${side}`], hold.grips[side]) < 0.16, `wrist ${side} was off the edge`));
});

test('whoever waits long below an edge rests one hand after the other, hangs under the one that holds, and takes hold again before getting up', () => {
  const height = 2.6;
  const ground = cliff(height);
  const simulation = towardACliff(height, waiting, ({ stage }) => stage === 'hanging');
  const rested = new Set<Side>();
  const gripped = (side: Side): boolean => distanceBetween(simulation.body()[`wrist${side}`], simulation.walker().hold!.grips[side]) < 0.16;
  let was = simulation.body();
  for (let tick = 0; tick < 16 / TICK; tick++) {
    simulation.step({ forward: 0, turn: 0 }, TICK);
    const body = simulation.body();
    const { limit, degrees } = worstExcess(body);
    assert.ok(degrees < 8, `at tick ${tick} ${limit.pivot} was ${degrees.toFixed(1)} degrees out of range`);
    JOINTS.forEach((joint) => {
      assert.ok(ground.under(normalize(body[joint])).radius - length(body[joint]) < 0.01, `at tick ${tick} ${joint} was in the rock`);
      assert.ok(distanceBetween(body[joint], was[joint]) < (tick < 30 ? 0.26 : 0.12), `at tick ${tick} ${joint} leapt ${distanceBetween(body[joint], was[joint]).toFixed(2)} m`);
    });
    assert.ok(tick < 30 || SIDES.some(gripped), `at tick ${tick} no hand held on`);
    SIDES.forEach((side) => {
      if (tick < 60 || length(body[`wrist${side}`]) > length(body.pelvis) + 0.05) return;
      if (length(body[`shoulder${side === 'L' ? 'R' : 'L'}`]) - length(body[`shoulder${side}`]) > 0.03) rested.add(side);
    });
    was = body;
  }
  assert.deepEqual([...rested].sort(), ['L', 'R'], 'not every hand came to rest under a raised shoulder');
  for (let tick = 0; tick < 4 / TICK && !isOnTop(simulation, height); tick++) simulation.step({ forward: 1, turn: 0 }, TICK);
  assert.ok(isOnTop(simulation, height));
});

test('he lets go when he wants to go back, and falls to the ground', () => {
  let hung = 0;
  const simulation = towardACliff(2.6, (each) => (hung > 60 ? { forward: 0, turn: 2 } : waiting(each)), ({ stage }) => {
    hung += stage === 'hanging' ? 1 : 0;
    return false;
  });
  assert.ok(hung > 60);
  assert.equal(simulation.walker().hold, null);
  assert.ok(heightOf(simulation) < 0.05);
});

test('an edge out of reach of a jump is not caught', () => {
  const simulation = towardACliff(5, climbing, ({ stage }) => stage !== undefined);
  assert.equal(simulation.walker().hold, null);
  assert.ok(heightOf(simulation) < 3);
});

test('each effort takes over the speed of the one before, so the weight never jumps', () => {
  const start = { ahead: -0.25, up: -0.7, aheadSpeed: 0, upSpeed: 0 };
  let hold: Hold = caught({ edge: [0, 0, 0], grips: { L: [0, 0, 0], R: [0, 0, 0] }, lead: 'L', weight: start });
  let [before, isUp] = [start as Hold['weight'], false];
  for (let tick = 0; tick < LONG && !isUp; tick++) {
    const next = stepHold(hold, 'up', TICK, GRAVITY);
    const pushed = Math.hypot(next.weight.aheadSpeed - before.aheadSpeed, next.weight.upSpeed - before.upSpeed) / TICK;
    assert.ok(pushed < 2 * GRAVITY, `at tick ${tick} he would have needed ${(pushed / GRAVITY).toFixed(1)} times his weight`);
    [before, isUp, hold] = [next.weight, next.isUp, next.hold ?? hold];
  }
  assert.ok(isUp);
});

test('running at an edge a little above his reach, he springs up to it without being asked to jump', () => {
  for (const height of [1.9, 2.15]) {
    const simulation = towardACliff(height, () => ({ forward: 3.3, turn: 0 }), ({ simulation: now }) => isOnTop(now, height));
    assert.ok(isOnTop(simulation, height), `at ${height} m he ended ${heightOf(simulation).toFixed(2)} m up`);
  }
});
