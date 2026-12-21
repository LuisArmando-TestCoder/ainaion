import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHeadingLatch, STILL, STEERING, paceOf, steerIntent, withoutDeadZone, type MoveCommand } from '../src/app/steering.ts';
import { createViewHeading, VIEW_FOLLOW } from '../src/app/view-heading.ts';
import { dashEffort, stanceFractionAt, STANCE_FRACTION, targetPose } from '../src/engine/anim/gait.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { distanceBetween, dot, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { PACES, SLIDE, sliding, WALK_SPEED, type Ground } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const FLAT: Ground = { under: () => ({ radius: 420 }) };
const START: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const NORTH: Vec3 = [0, 1, 0];
const AHEAD: MoveCommand = { ...STILL, ahead: 1 };
const QUICKEST_STEPS_PER_SECOND = 3.6;
const STOPPING_METRES = 1.4;

function drive(simulation: Simulation, command: MoveCommand, cameraForward: Vec3, seconds: number): void {
  for (let t = 0; t < seconds; t += STEP) simulation.step(steerIntent(command, cameraForward, simulation.walker()), STEP);
}

const fresh = (): Simulation => createSimulation(FLAT, START, EAST);

test('with no input the being never moves by itself', () => {
  const simulation = fresh();
  const before = simulation.walker();
  drive(simulation, STILL, NORTH, 10);
  assert.equal(simulation.walker().speed, 0);
  assert.ok(distanceBetween(simulation.walker().position, before.position) < 1e-9);
  assert.ok(dot(simulation.walker().forward, before.forward) > 1 - 1e-9);
});

test('pushing ahead walks where the camera looks, whichever way the being was facing', () => {
  const simulation = fresh();
  const before = simulation.walker().position;
  drive(simulation, AHEAD, NORTH, 3);
  assert.ok(dot(simulation.walker().forward, NORTH) > 0.99);
  assert.ok(simulation.walker().position[1] - before[1] > 2);
});

test('left, right and back are relative to the camera too', () => {
  const cases = [
    { command: { ...STILL, aside: 1 }, toward: [0, -1, 0] as Vec3 },
    { command: { ...STILL, aside: -1 }, toward: [0, 1, 0] as Vec3 },
    { command: { ...STILL, ahead: -1 }, toward: [-1, 0, 0] as Vec3 },
  ];
  cases.forEach(({ command, toward }) => {
    const simulation = fresh();
    const before = simulation.walker().position;
    drive(simulation, command, EAST, 4);
    const moved = [0, 1, 2].map((axis) => simulation.walker().position[axis]! - before[axis]!) as unknown as Vec3;
    assert.ok(dot(moved, toward) > 2, `moved ${dot(moved, toward).toFixed(2)} m the asked way`);
    assert.ok(simulation.walker().speed > 0, 'the being walked backward instead of turning round');
  });
});

function settledSpeed(command: MoveCommand): number {
  const simulation = fresh();
  drive(simulation, command, EAST, 5);
  return simulation.walker().speed;
}

test('there are four paces: stroll, walk, jog and sprint', () => {
  const stroll = settledSpeed({ ...STILL, ahead: STEERING.strollTilt });
  const walk = settledSpeed({ ...AHEAD, walking: true });
  const jog = settledSpeed(AHEAD);
  const sprint = settledSpeed({ ...AHEAD, sprinting: true });
  assert.ok(Math.abs(stroll - WALK_SPEED * PACES.stroll) < 0.02);
  assert.ok(Math.abs(walk - WALK_SPEED * PACES.walk) < 0.02);
  assert.ok(Math.abs(jog - WALK_SPEED * PACES.jog) < 0.02);
  assert.ok(Math.abs(sprint - WALK_SPEED * PACES.sprint) < 0.02);
  assert.ok(stroll < walk && walk < jog && jog < sprint);
});

test('tilting the stick further always goes faster, with no jump in pace', () => {
  const tilts = Array.from({ length: 101 }, (_, index) => index / 100);
  const paces = tilts.map((tilt) => paceOf({ ...STILL, ahead: tilt }));
  paces.slice(1).forEach((pace, index) => {
    assert.ok(pace > paces[index]!, `pace fell at tilt ${tilts[index + 1]}`);
    assert.ok(pace - paces[index]! < 0.06, `pace jumped at tilt ${tilts[index + 1]}`);
  });
  assert.equal(paces.at(-1), PACES.jog);
});

test('a resting stick inside the dead zone gives no movement', () => {
  assert.deepEqual(withoutDeadZone(STEERING.deadZone * 0.9, 0), [0, 0]);
  assert.ok(withoutDeadZone(STEERING.deadZone * 1.1, 0)[0] > 0);
  assert.ok(Math.abs(Math.hypot(...withoutDeadZone(0.8, 0.8)) - 1) < 1e-9);
});

test('letting go of a sprint stops the being within a couple of strides', () => {
  const simulation = fresh();
  drive(simulation, { ...AHEAD, sprinting: true }, EAST, 4);
  const released = simulation.walker().position;
  drive(simulation, STILL, EAST, 2);
  assert.equal(simulation.walker().speed, 0);
  assert.ok(distanceBetween(simulation.walker().position, released) < STOPPING_METRES);
});

test('sprinting shortens ground contact instead of spinning the legs, and keeps joints in range', () => {
  assert.equal(stanceFractionAt(WALK_SPEED), STANCE_FRACTION);
  assert.ok(stanceFractionAt(WALK_SPEED * PACES.sprint) < 0.5);
  const simulation = fresh();
  drive(simulation, { ...AHEAD, sprinting: true }, EAST, 3);
  let cycles = 0;
  let worst = 0;
  for (let i = 0; i < 240; i++) {
    const before = simulation.walker().phase;
    simulation.step(steerIntent({ ...AHEAD, sprinting: true }, EAST, simulation.walker()), STEP);
    const advanced = Math.abs(simulation.walker().phase - before);
    cycles += Math.min(advanced, 1 - advanced);
    worst = Math.max(worst, worstExcess(simulation.body()).degrees);
  }
  const stepsPerSecond = (cycles * 2) / (240 * STEP);
  assert.ok(stepsPerSecond < QUICKEST_STEPS_PER_SECOND, `${stepsPerSecond.toFixed(2)} steps a second`);
  assert.ok(worst < 3, `a joint went ${worst.toFixed(1)} degrees past its range`);
});

test('the camera keeps its heading while you look, and only drifts behind a moving being afterwards', () => {
  const simulation = fresh();
  drive(simulation, AHEAD, EAST, 2);
  const walker = simulation.walker();
  const looking = createViewHeading(NORTH);
  const idle = createViewHeading(NORTH);
  let held: Vec3 = NORTH;
  let drifted: Vec3 = NORTH;
  for (let t = 0; t < VIEW_FOLLOW.restSeconds + 2; t += STEP) {
    held = looking.step(walker, held, true, STEP);
    drifted = idle.step(walker, drifted, false, STEP);
  }
  assert.ok(dot(held, NORTH) > 1 - 1e-9);
  assert.ok(dot(drifted, walker.forward) > dot(NORTH, walker.forward) + 0.3);
  const resting = createViewHeading(NORTH);
  let still: Vec3 = NORTH;
  for (let t = 0; t < 5; t += STEP) still = resting.step({ ...walker, speed: 0 }, still, false, STEP);
  assert.ok(dot(still, NORTH) > 1 - 1e-9);
});

test('spinning the camera while a direction is held does not change where the being is going', () => {
  const latch = createHeadingLatch();
  const up = START;
  assert.ok(dot(latch.reference(AHEAD, EAST, up), EAST) > 1 - 1e-9);
  assert.ok(dot(latch.reference(AHEAD, NORTH, up), EAST) > 1 - 1e-9, 'the held direction followed the camera');
  assert.ok(dot(latch.reference({ ...AHEAD, sprinting: true }, NORTH, up), EAST) > 1 - 1e-9, 'sprinting re-aimed the being');
});

test('a new direction, or pressing again after letting go, is read against the camera as it is now', () => {
  const latch = createHeadingLatch();
  const up = START;
  latch.reference(AHEAD, EAST, up);
  assert.ok(dot(latch.reference({ ...STILL, aside: 1 }, NORTH, up), NORTH) > 1 - 1e-9);
  latch.reference(STILL, NORTH, up);
  assert.ok(dot(latch.reference({ ...STILL, aside: 1 }, EAST, up), EAST) > 1 - 1e-9);
  const nudged = { ...STILL, ahead: Math.cos(0.1), aside: Math.sin(0.1) };
  latch.reference(STILL, EAST, up);
  latch.reference(AHEAD, EAST, up);
  assert.ok(dot(latch.reference(nudged, NORTH, up), EAST) > 1 - 1e-9, 'a small stick wobble re-aimed the being');
});

test('a sprint bursts to full speed in well under a second, like a dash', () => {
  const simulation = fresh();
  drive(simulation, { ...AHEAD, sprinting: true }, EAST, 0.5);
  assert.ok(simulation.walker().speed > WALK_SPEED * PACES.sprint * 0.9, `only ${simulation.walker().speed} m/s after half a second`);
});

test('the sprint is a ninja run: torso thrown forward, head up, both arms trailing behind', () => {
  const sprint = WALK_SPEED * PACES.sprint;
  assert.equal(dashEffort(WALK_SPEED * PACES.jog), 0);
  assert.equal(dashEffort(sprint), 1);
  for (let phase = 0; phase < 1; phase += 0.05) {
    const pose = targetPose(phase, sprint);
    const spine = sub(pose.neck, pose.pelvis);
    const leanDegrees = (Math.atan2(spine[2], spine[1]) * 180) / Math.PI;
    assert.ok(leanDegrees > 25 && leanDegrees < 50, `lean ${leanDegrees} at phase ${phase}`);
    const gaze = sub(pose.head, pose.neck);
    assert.ok(Math.atan2(gaze[2], gaze[1]) * 180 / Math.PI < leanDegrees * 0.6, 'the head drops with the torso');
    (['L', 'R'] as const).forEach((side) => {
      assert.ok(pose[`wrist${side}`][2] < pose[`shoulder${side}`][2] - 0.2, `wrist ${side} is not behind its shoulder at phase ${phase}`);
      assert.ok(pose[`wrist${side}`][2] < pose.pelvis[2] + 0.05, `wrist ${side} is ahead of the hips at phase ${phase}`);
    });
  }
  const jogging = Array.from({ length: 20 }, (_, index) => targetPose(index / 20, WALK_SPEED * PACES.jog));
  assert.ok(jogging.some((pose) => pose.wristR[2] > pose.shoulderR[2]), 'a jog still pumps the arms forward');
});

function slideOn(grade: number, seconds: number): Simulation {
  const tilted: Ground = { under: (direction) => ({ radius: 425 - grade * direction[0] * 425 }) };
  const simulation = createSimulation(tilted, START, EAST);
  drive(simulation, { ...AHEAD, sprinting: true }, EAST, 1.5);
  drive(simulation, { ...AHEAD, sprinting: true, sliding: true }, EAST, seconds);
  return simulation;
}

test('sliding out of a sprint glides on flat sand, losing speed to friction until the being stands up', () => {
  const early = slideOn(0, 0.5).walker();
  assert.ok(sliding(early));
  assert.ok(early.speed < WALK_SPEED * PACES.sprint && early.speed > SLIDE.slowest);
  const late = slideOn(0, 6).walker();
  assert.ok(!sliding(late), 'the slide never ended');
});

test('sliding down a dune keeps its speed and gathers more, up to a cap', () => {
  const downhill = slideOn(0.4, 4).walker();
  assert.ok(sliding(downhill));
  assert.ok(downhill.speed > WALK_SPEED * PACES.sprint);
  assert.ok(downhill.speed <= SLIDE.fastest);
});

test('a slide crouches low over gliding feet, leaves a trail, and keeps joints in range', () => {
  const simulation = slideOn(0.25, 0.2);
  const printsBefore = simulation.footprints.count();
  let worst = 0;
  let lowest = Infinity;
  const standing = Math.hypot(...fresh().body().pelvis) - Math.hypot(...fresh().walker().position);
  for (let i = 0; i < 90; i++) {
    simulation.step(steerIntent({ ...AHEAD, sprinting: true, sliding: true }, EAST, simulation.walker()), STEP);
    worst = Math.max(worst, worstExcess(simulation.body()).degrees);
    lowest = Math.min(lowest, Math.hypot(...simulation.body().pelvis) - Math.hypot(...simulation.walker().position));
  }
  assert.ok(lowest < standing - 0.2, `the hips only dropped ${(standing - lowest).toFixed(2)} m`);
  assert.ok(simulation.footprints.count() - printsBefore >= 8, 'the slide left no marks');
  assert.ok(worst < 6, `a joint went ${worst.toFixed(1)} degrees past its range`);
});

test('a slide cannot start from a walk', () => {
  const simulation = fresh();
  drive(simulation, { ...AHEAD, sliding: true, walking: true }, EAST, 2);
  assert.ok(!sliding(simulation.walker()));
});
