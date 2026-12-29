/** @central A jump obeys mechanics, whatever it looks like: the legs give the weight its speed before the feet leave, in the air the weight follows a parabola however the limbs move, the fall is taken out over the knees, and a somersault keeps its spin, turning faster the smaller the body is folded. Each is measured on the drawn body, not on the numbers that drive it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { somersault, SOMERSAULT, turnedAt } from '../src/engine/anim/somersault.ts';
import { REST_POSE, SIDES, type BodyPose } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { massCentre, SEGMENTS, turningInertia } from '../src/engine/body/mass-centre.ts';
import { dot, normalize, rotateAround, sub } from '../src/engine/math/vec3.ts';
import { PARKOUR } from '../src/engine/physics/parkour.ts';
import { readPosture } from '../src/engine/body/posture-reading.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { PACES, type WalkerIntent, type WalkerState } from '../src/engine/physics/walker.ts';
import { EAST, FLAT, ORIGIN, SPHERE_RADIUS } from './support/terrains.ts';

const STEP = 1 / 60;
const PRESSED_AT = 100;

interface Moment {
  readonly walker: WalkerState;
  readonly body: BodyPose;
  readonly height: number;
}

function played(forward: number, presses: readonly number[], frames = 260): readonly Moment[] {
  const simulation = createSimulation(FLAT, ORIGIN, EAST);
  return Array.from({ length: frames }, (_, frame) => {
    const intent: WalkerIntent = { forward, turn: 0, jump: presses.some((press) => frame >= press && frame < press + 4) };
    simulation.step(intent, STEP);
    const body = simulation.body();
    return { walker: simulation.walker(), body, height: Math.hypot(...massCentre(body)) - SPHERE_RADIUS };
  });
}

const speedsOf = (moments: readonly Moment[]): readonly number[] => moments.slice(1).map(({ height }, index) => (height - moments[index]!.height) / STEP);
const stagesOf = (moments: readonly Moment[]): readonly string[] => moments.map(({ walker }) => walker.leap.stage).filter((stage, index, all) => stage !== all[index - 1]);
const posture = ({ walker, body }: Moment) => readPosture(body, walker.position.map((value) => value / Math.hypot(...walker.position)) as never, walker.forward, SPHERE_RADIUS);

const RUNS = [['from standing', 0], ['at a run', PACES.sprint]] as const;

test('the segments of the body weigh as much as the whole', () => {
  assert.ok(Math.abs(SEGMENTS.reduce((sum, { share }) => sum + share, 0) - 1) < 0.002);
});

RUNS.forEach(([name, forward]) => {
  const jump = played(forward, [PRESSED_AT]);
  const first = jump.findIndex(({ walker }) => !walker.grounded);
  const last = jump.findIndex(({ walker }, index) => index > first && walker.grounded);

  test(`${name}: the body gathers, pushes, flies, takes the fall and is itself again`, () => {
    assert.deepEqual(stagesOf(jump), ['none', 'gathering', 'pushing', 'flying', 'landing', 'none']);
    assert.ok((first - PRESSED_AT) * STEP < 0.36, `it takes ${(first - PRESSED_AT) * STEP} s to leave the ground`);
  });

  test(`${name}: the push gives the weight its speed, not the moment the feet leave`, () => {
    const speeds = speedsOf(jump);
    const [before, after] = [speeds[first - 2]!, speeds[first]!];
    assert.ok(before > PARKOUR.jump.speed * 0.6, `the weight rises only at ${before} m/s at the end of the push`);
    assert.ok(after < PARKOUR.jump.speed + 0.4, `the weight leaves at ${after} m/s`);
  });

  test(`${name}: in the air the weight falls as a thrown stone does, however the limbs move`, () => {
    const start = first + 4;
    const flight = jump.slice(start, last - 1);
    const lasts = (flight.length - 1) * STEP;
    const launch = (flight.at(-1)!.height - flight[0]!.height) / lasts + (GRAVITY * lasts) / 2;
    flight.forEach(({ height }, index) => {
      const t = index * STEP;
      const off = Math.abs(height - (flight[0]!.height + launch * t - (GRAVITY * t * t) / 2));
      assert.ok(off < 0.03, `the weight is ${off} m off its path at frame ${start + index}`);
    });
  });

  test(`${name}: the knees take the fall and nothing leaves its range`, () => {
    const landing = jump.slice(last, last + 14);
    const deepest = Math.max(...landing.flatMap((moment) => SIDES.map((side) => posture(moment).kneeBend[side])));
    assert.ok(deepest > 55, `the knees bend only ${deepest} degrees`);
    jump.slice(PRESSED_AT).forEach(({ body }, index) => assert.ok(worstExcess(body).degrees < 1.5, `${worstExcess(body).limit.pivot} is ${worstExcess(body).degrees} degrees out of range at frame ${PRESSED_AT + index}`));
  });
});

const SOFTLY = { raised: 600, rested: 260 } as const;

function quickestArm(moments: readonly Moment[]): number {
  const upperArm = ({ body }: Moment, side: (typeof SIDES)[number]) => normalize(sub(body[`elbow${side}`], body[`shoulder${side}`]));
  const turns = moments.slice(1).flatMap((moment, index) => SIDES.map((side) => Math.acos(Math.min(1, dot(upperArm(moments[index]!, side), upperArm(moment, side))))));
  return (Math.max(...turns) * 180) / Math.PI / STEP;
}

RUNS.forEach(([name, forward]) => {
  test(`${name}: the arms are raised softly, not thrown up at one speed`, () => {
    const raise = played(forward, [PRESSED_AT]).filter(({ walker }, index) => index >= PRESSED_AT && (walker.leap.stage === 'pushing' || walker.leap.stage === 'flying'));
    assert.ok(quickestArm(raise) < SOFTLY.raised, `an arm turns at ${quickestArm(raise)} degrees a second`);
  });
});

test('from standing: the arms come to rest softly after the landing', () => {
  const rest = played(0, [PRESSED_AT]).filter(({ walker }, index) => index > PRESSED_AT && (walker.leap.stage === 'landing' || walker.leap.stage === 'none'));
  assert.ok(quickestArm(rest) < SOFTLY.rested, `an arm turns at ${quickestArm(rest)} degrees a second`);
});

test('at a run one leg leads and the other trails, and from standing both leave together', () => {
  const apart = (forward: number): number => {
    const jump = played(forward, [PRESSED_AT]);
    const middle = jump.filter(({ walker }) => !walker.grounded)[25]!;
    return Math.abs(sub(middle.body.ankleL, middle.body.ankleR)[0]);
  };
  assert.ok(apart(PACES.sprint) > 0.5, `the feet are ${apart(PACES.sprint)} m apart`);
  assert.ok(apart(0) < 0.2);
});

test('the higher the fall, the deeper the knees go', () => {
  const lowest = (presses: readonly number[]): number => {
    const jump = played(0, presses, 300);
    const last = jump.findLastIndex(({ walker }) => !walker.grounded) + 1;
    return Math.min(...jump.slice(last).map((moment) => posture(moment).hipHeight));
  };
  assert.ok(lowest([PRESSED_AT, PRESSED_AT + 45]) < lowest([PRESSED_AT]) - 0.03);
});

test('a second press during the gathering is kept for the air', () => {
  const jump = played(0, [PRESSED_AT, PRESSED_AT + 8]);
  assert.ok(jump.some(({ walker }) => walker.feat === 'flip'));
});

test('letting go during the push does not take the jump back, nor the speed of a run', () => {
  const simulation = createSimulation(FLAT, ORIGIN, EAST);
  for (let frame = 0; frame < PRESSED_AT; frame++) simulation.step({ forward: PACES.sprint, turn: 0 }, STEP);
  const before = simulation.walker().speed;
  simulation.step({ forward: PACES.sprint, turn: 0, jump: true }, STEP);
  for (let frame = 0; frame < 20; frame++) simulation.step({ forward: 0, turn: 0 }, STEP);
  assert.ok(!simulation.walker().grounded && simulation.walker().speed >= before - 1e-6);
});

test('a somersault keeps its spin: small and fast, long and slow, and the weight stays on its path', () => {
  const axis = [1, 0, 0] as const;
  const { kicked, settles } = SOMERSAULT;
  const width = 0.01;
  const spins = Array.from({ length: 60 }, (_, index) => {
    const progress = kicked + width + ((settles - kicked - 2 * width) * index) / 59;
    const rate = (turnedAt(progress + width) - turnedAt(progress - width)) / (2 * width);
    const inertia = turningInertia(somersault(REST_POSE, progress), axis);
    return { rate, inertia, spin: rate * inertia };
  });
  const [least, most] = [Math.min(...spins.map(({ spin }) => spin)), Math.max(...spins.map(({ spin }) => spin))];
  assert.ok(most / least < 1.08, `the spin changes by ${(most / least - 1) * 100} percent in the air`);
  const [small, long] = [spins.reduce((a, b) => (a.inertia < b.inertia ? a : b)), spins.reduce((a, b) => (a.inertia > b.inertia ? a : b))];
  assert.ok(small.rate > 2 * long.rate, `folded it turns at ${small.rate}, stretched at ${long.rate}`);
  assert.ok(Math.abs(turnedAt(1) - 2 * Math.PI) < 1e-9);
  for (let progress = 0; progress <= 1; progress += 0.05) {
    const off = Math.hypot(...sub(massCentre(somersault(REST_POSE, progress)), massCentre(REST_POSE)));
    assert.ok(off < 0.02, `the weight is ${off} m off at ${progress}`);
  }
  assert.ok(rotateAround([0, 1, 0], [1, 0, 0], 0.5)[2] > 0, 'it turns head first over the way it goes');
});
