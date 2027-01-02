import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acrobatic, FEATS, ON_THE_GROUND, type Feat } from '../src/engine/anim/acrobatics.ts';
import { targetPose } from '../src/engine/anim/gait.ts';
import { BONES, JOINTS, REST_POSE, type BodyPose } from '../src/engine/body/anatomy.ts';
import { normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { carriedWalker } from '../src/engine/physics/gateway.ts';
import { ledgeMoveFor, ledgePoint, leapFor, PARKOUR } from '../src/engine/physics/parkour.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { createWalker, PACES, STEP_UP, stepWalker, WALK_SPEED, type Ground, type WalkerIntent, type WalkerState } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const RADIUS = 100;
const EAST: Vec3 = [1, 0, 0];
const START: Vec3 = normalize([-0.05, 0, 1]);
const FLAT: Ground = { under: () => ({ radius: RADIUS }) };
const SPRINT: WalkerIntent = { forward: PACES.sprint, turn: 0 };
const radiusOf = (state: WalkerState): number => Math.hypot(...state.position);
const lengthOf = (vector: Vec3): number => Math.hypot(...vector);

function terrace(rise: number): Ground {
  return { under: (direction) => ({ radius: RADIUS + (direction[0] > 0 ? rise : 0) }) };
}

function run(ground: Ground, script: (frame: number, state: WalkerState) => WalkerIntent, frames: number, from = createWalker(START, EAST, ground)): WalkerState[] {
  const states: WalkerState[] = [];
  let walker = from;
  for (let frame = 0; frame < frames; frame++) {
    walker = stepWalker(walker, script(frame, walker), STEP, ground).state;
    states.push(walker);
  }
  return states;
}

const sprinting = (ground: Ground, frames = 90): WalkerState => run(ground, () => SPRINT, frames).at(-1)!;
const peakOf = (states: readonly WalkerState[]): number => Math.max(...states.map(radiusOf)) - RADIUS;

test('a jump leaves the ground, peaks where its launch speed says and lands again', () => {
  const flight = run(FLAT, (frame) => ({ forward: 0, turn: 0, jump: frame < 5 }), 120);
  const expected = PARKOUR.jump.speed ** 2 / (2 * GRAVITY);
  assert.ok(Math.abs(peakOf(flight) - expected) < 0.08, `peak ${peakOf(flight)}, expected ${expected}`);
  assert.ok(flight.some((state) => !state.grounded));
  assert.ok(flight.at(-1)!.grounded);
  assert.equal(flight.at(-1)!.fallSpeed, 0);
});

test('holding jump hops again on every landing, as the reference auto-jump does', () => {
  const flight = run(FLAT, () => ({ forward: 0, turn: 0, jump: true }), 240);
  const takeoffs = flight.filter((state, index) => !state.grounded && (flight[index - 1]?.grounded ?? true)).length;
  assert.ok(takeoffs >= 2, `${takeoffs} take-offs`);
  assert.ok(peakOf(flight) < 1.2, 'holding the key must not double jump');
});

test('a second press in the air jumps once more with a flip, and a third does nothing', () => {
  const presses = (frames: readonly number[]) => run(FLAT, (frame) => ({ forward: 0, turn: 0, jump: frames.includes(frame) }), 200);
  const single = peakOf(presses([0]));
  const double = presses([0, 20]);
  assert.ok(peakOf(double) > single + 0.5, `double ${peakOf(double)}, single ${single}`);
  assert.equal(double[21]!.feat, 'flip');
  assert.ok(Math.abs(peakOf(presses([0, 20, 40])) - peakOf(double)) < 1e-9);
  assert.equal(double.at(-1)!.airJumps, 0);
});

test('momentum is kept in the air, and steering in the air is weaker than on the ground', () => {
  const start = sprinting(FLAT);
  const flight = run(FLAT, (frame) => ({ forward: 0, turn: 0, jump: frame === 0 }), 30, start);
  assert.ok(flight.at(-1)!.speed >= flight[0]!.speed - 1e-9 && flight[0]!.speed > start.speed * 0.95, 'letting go of the stick in the air must not brake');
  const fromRest = (jump: boolean): number => run(FLAT, () => ({ forward: PACES.sprint, turn: 0, jump }), 20).at(-1)!.speed;
  assert.ok(fromRest(true) < fromRest(false));
  assert.ok(fromRest(true) > 0);
});

test('a bullet jump out of a slide launches further and higher than a jump, spinning once', () => {
  const start = sprinting(FLAT);
  const leap = (slide: boolean): WalkerState[] => run(FLAT, (frame) => ({ ...SPRINT, slide, jump: frame === 12 }), 200, start);
  const [bullet, plain] = [leap(true), leap(false)];
  const flown = (states: readonly WalkerState[]): number => states.filter((state) => !state.grounded).length;
  assert.equal(bullet[12]!.feat, 'bullet');
  assert.ok(peakOf(bullet) > peakOf(plain) && flown(bullet) > flown(plain));
  assert.ok(bullet[13]!.speed > start.speed, 'a bullet jump adds forward speed');
  assert.ok(bullet.some((state) => state.feat === 'bullet' && state.featProgress > 0.9), 'the spin runs to its end');
});

test('aiming higher makes a bullet jump steeper', () => {
  const body = { grounded: true, crouched: true, speed: 4, airJumps: 0 };
  const ask = (aim: number) => leapFor(body, { held: true, pressed: true, aim })!;
  assert.ok(ask(0.4).up > ask(-0.4).up);
  assert.ok(ask(0.4).ahead < ask(-0.4).ahead);
  assert.ok(ask(-3).up > 0 && ask(3).ahead >= body.speed);
});

test('dropping into a slide gives one burst of speed, and not again until the cooldown has passed', () => {
  const start = sprinting(FLAT);
  const first = run(FLAT, () => ({ ...SPRINT, slide: true }), 6, start);
  assert.ok(first[0]!.speed > start.speed + PARKOUR.slide.boost * 0.8);
  const released = run(FLAT, () => SPRINT, 12, first.at(-1)!);
  const again = run(FLAT, () => ({ ...SPRINT, slide: true }), 2, released.at(-1)!);
  assert.ok(again[0]!.speed <= released.at(-1)!.speed, 'a second slide inside the cooldown must not boost');
});

test('the height of a ledge picks the move, in the bands of the reference parkour system', () => {
  assert.equal(ledgeMoveFor(0.7)?.feat, 'step');
  assert.equal(ledgeMoveFor(1.1)?.feat, 'vault');
  assert.equal(ledgeMoveFor(1.9)?.feat, 'mantle');
  assert.equal(ledgeMoveFor(2.6), null);
  assert.equal(ledgeMoveFor(-1), null);
});

const LEDGES: readonly (readonly [number, Feat])[] = [[0.7, 'step'], [1.1, 'vault']];

LEDGES.forEach(([rise, feat]) => {
  test(`sprinting into a ${rise} m ledge performs a ${feat} and ends standing on top`, () => {
    const ground = terrace(rise);
    const states = run(ground, () => SPRINT, 360);
    assert.ok(states.some((state) => state.feat === feat && state.ledge !== null), `no ${feat} happened`);
    const end = states.at(-1)!;
    assert.ok(end.position[0] > 0 && end.grounded && end.ledge === null);
    assert.ok(Math.abs(radiusOf(end) - RADIUS - rise) < 1e-6);
    states.forEach((state) => assert.ok(radiusOf(state) >= ground.under(normalize(state.position)).radius - 1e-9, 'the body went through the ledge'));
    const jumps = states.slice(1).map((state, index) => lengthOf(sub(state.position, states[index]!.position)));
    assert.ok(Math.max(...jumps) < 0.2, `the body jumped ${Math.max(...jumps)} m in one step`);
  });
});

const UPSTAIRS = 3;
const RAILS: readonly number[] = [0.7, 1, 1.3, 1.9];

RAILS.forEach((rail) => {
  test(`over a ${rail} m rail with the floor ${UPSTAIRS} m lower behind it, he falls and is never carried down`, () => {
    const heightAt = (across: number): number => (across > 0.06 ? 0 : across > 0 ? UPSTAIRS + rail : UPSTAIRS);
    const ground: Ground = { under: (direction) => ({ radius: RADIUS + heightAt(direction[0] * RADIUS) }) };
    const states = run(ground, () => ({ forward: 1, turn: 0, jump: true }), 500);
    assert.ok(states.some((state) => state.position[0] > 0 && state.grounded && Math.abs(radiusOf(state) - RADIUS) < 1e-6), 'he never came down behind the rail');
    states.slice(1).forEach((state, index) => {
      const before = states[index]!;
      const fallen = radiusOf(before) - radiusOf(state);
      const falls = Math.max(state.fallSpeed, before.fallSpeed) / 60;
      assert.ok(before.grounded || state.hold !== null || before.hold !== null || fallen <= falls + 0.01, `sank ${fallen} m in a step in which he fell ${falls} m`);
    });
  });
});

test('sprinting into a 1.9 m ledge, he takes its edge in his hands and ends standing on top', () => {
  const states = run(terrace(1.9), () => SPRINT, 360);
  assert.ok(states.some((state) => state.hold !== null), 'he never took hold');
  const end = states.at(-1)!;
  assert.ok(end.position[0] > 0 && end.grounded && end.hold === null);
  assert.ok(Math.abs(radiusOf(end) - RADIUS - 1.9) < 1e-6);
  const jumps = states.slice(1).map((state, index) => lengthOf(sub(state.position, states[index]!.position)));
  assert.ok(Math.max(...jumps) < 0.2, `the body jumped ${Math.max(...jumps)} m in one step`);
});

test('a ledge is climbed from a walk only when jump is held, and a wall too high is never climbed', () => {
  const walk = (jump: boolean, rise: number): WalkerState => run(terrace(rise), () => ({ forward: 1, turn: 0, jump }), 400).at(-1)!;
  assert.ok(walk(false, STEP_UP + 0.5).position[0] < 0);
  assert.ok(walk(true, STEP_UP + 0.5).position[0] > 0);
  assert.ok(run(terrace(4), () => ({ ...SPRINT, jump: true }), 400).at(-1)!.position[0] < 0);
});

test('a ledge path starts at the foot, ends on top and rises before it crosses', () => {
  const ledge = { from: [0, 0, RADIUS] as Vec3, to: [0.6, 0, RADIUS + 1.5] as Vec3, over: Math.hypot(0.6, RADIUS + 1.5), rim: 1 };
  assert.ok(lengthOf(sub(ledgePoint(ledge, 0), ledge.from)) < 1e-9);
  assert.ok(lengthOf(sub(ledgePoint(ledge, 1), ledge.to)) < 1e-9);
  const early = ledgePoint(ledge, 0.3);
  assert.ok(early[0] < 0.01 && lengthOf(early) > RADIUS + 0.4);
});

function cliffTop(drop: number): Ground {
  return { under: (direction) => ({ radius: RADIUS + (direction[0] > 0 ? 0 : drop) }) };
}

test('landing a long fall at a run turns into a roll that keeps the speed, and a short drop does not', () => {
  const offThe = (drop: number): WalkerState[] => run(cliffTop(drop), () => SPRINT, 260);
  const high = offThe(3);
  const landing = high.findIndex((state, index) => state.grounded && index > 0 && !high[index - 1]!.grounded && radiusOf(state) < RADIUS + 0.01);
  assert.equal(high[landing]!.landing?.kind, 'roll');
  assert.ok(high[landing + 20]!.speed > WALK_SPEED * PACES.sprint * 0.9, 'the roll lost the run');
  assert.equal(high.at(-1)!.landing, null);
  assert.ok(offThe(0.5).every((state) => state.landing === null));
});

test('running down a slope keeps the feet on the ground', () => {
  const slope: Ground = { under: (direction) => ({ radius: RADIUS - 0.35 * RADIUS * direction[0] }) };
  const states = run(slope, () => SPRINT, 240);
  assert.ok(states.slice(5).every((state) => state.grounded));
});

test('no jump or ledge move starts in water', () => {
  const sea = RADIUS + 1;
  let walker = createWalker(START, EAST, FLAT);
  for (let frame = 0; frame < 120; frame++) walker = stepWalker(walker, { forward: 1, turn: 0, jump: true }, STEP, FLAT, sea).state;
  assert.equal(walker.feat, 'none');
  assert.ok(radiusOf(walker) <= sea);
});

const boneLengths = (pose: BodyPose): number[] => BONES.map(([a, b]) => lengthOf(sub(pose[b], pose[a])));
const LIMB_BONES = BONES.map(([a, b], index) => ({ index, limb: /knee|ankle|elbow|wrist/.test(a + b) }));

(Object.keys(FEATS) as Feat[]).forEach((feat) => {
  test(`the ${feat} pose keeps every limb bone its length and returns to the walking pose at both ends`, () => {
    const walking = targetPose(0.3, WALK_SPEED * PACES.sprint);
    const rest = boneLengths(walking);
    for (let progress = 0; progress <= 1.0001; progress += 0.05) {
      const pose = acrobatic(walking, { air: 1, rising: 0.3, feat, progress });
      JOINTS.forEach((joint) => assert.ok(pose[joint].every(Number.isFinite), `${joint} at ${progress}`));
      const lengths = boneLengths(pose);
      LIMB_BONES.filter(({ limb }) => limb).forEach(({ index }) => {
        const natural = lengthOf(sub(REST_POSE[BONES[index]![1]], REST_POSE[BONES[index]![0]]));
        assert.ok(Math.abs(lengths[index]! - natural) < 0.02, `bone ${BONES[index]!.join('-')} is ${lengths[index]} at ${progress}, naturally ${natural}`);
      });
    }
    assert.ok(rest.length > 0);
    [0, 1].forEach((progress) => {
      const pose = acrobatic(walking, { ...ON_THE_GROUND, feat, progress });
      JOINTS.forEach((joint) => assert.ok(lengthOf(sub(pose[joint], walking[joint])) < 1e-6, `${joint} is off at progress ${progress}`));
    });
  });
});

test('a bullet jump turns the whole body once around its spine and a flip once head over heels', () => {
  const walking = targetPose(0, 0);
  const headAt = (feat: Feat, progress: number): Vec3 => sub(acrobatic(walking, { air: 1, rising: 0, feat, progress }).head, acrobatic(walking, { air: 1, rising: 0, feat, progress }).pelvis);
  assert.ok(headAt('flip', 0.5)[1] < 0, 'half way through a flip the head is below the hips');
  const shoulders = (progress: number): number => {
    const pose = acrobatic(walking, { air: 1, rising: 0, feat: 'bullet', progress });
    return sub(pose.shoulderR, pose.shoulderL)[0];
  };
  assert.ok(shoulders(0) * shoulders(0.5) < 0, 'half way through the spin the shoulders have swapped sides');
});

test('a whole parkour run on a real simulation keeps the body finite and above the ground', () => {
  const ground = terrace(1.1);
  const simulation = createSimulation(ground, START, EAST);
  for (let frame = 0; frame < 420; frame++) {
    const walker = simulation.walker();
    simulation.step({ ...SPRINT, slide: frame > 60 && frame < 80, jump: frame === 75 || frame === 100 || frame > 300 }, STEP);
    const pose = simulation.body();
    JOINTS.forEach((joint) => {
      assert.ok(pose[joint].every(Number.isFinite), `${joint} at frame ${frame}`);
      assert.ok(lengthOf(pose[joint]) > ground.under(normalize(pose[joint])).radius - 0.05, `${joint} sank at frame ${frame}`);
    });
    assert.ok(lengthOf(sub(simulation.walker().position, walker.position)) < 0.35, `the being jumped at frame ${frame}`);
  }
  assert.ok(simulation.walker().position[0] > 0, 'the run never got over the ledge');
});

test('a being carried through a portal in the middle of a ledge move takes the ledge along', () => {
  const walker: WalkerState = { ...createWalker(START, EAST, FLAT), feat: 'mantle', ledge: { from: [0, 0, 100], to: [0.6, 0, 101.5], over: 101.5, rim: 0.5 } };
  const shift = (point: Vec3): Vec3 => [point[0] + 5, point[1], point[2]];
  const carried = carriedWalker(walker, { point: shift, direction: (direction) => direction });
  assert.deepEqual(carried.ledge, { from: [5, 0, 100], to: [5.6, 0, 101.5], over: 101.5 });
});

test('in a plain jump the arms stay low and calm instead of flapping', () => {
  const simulation = createSimulation(FLAT, START, EAST);
  let before: Vec3 | null = null;
  for (let frame = 0; frame < 150; frame++) {
    simulation.step({ forward: 0, turn: 0, jump: frame === 60 }, STEP);
    const pose = simulation.body();
    const up = normalize(pose.chest);
    (['L', 'R'] as const).forEach((side) => {
      const drop = -(lengthOf(pose[`wrist${side}`]) - lengthOf(pose[`shoulder${side}`]));
      assert.ok(drop > 0.25, `wrist ${side} is only ${drop} m below its shoulder at frame ${frame}`);
    });
    const hand = sub(pose.wristR, pose.shoulderR);
    if (before !== null && !simulation.walker().grounded) assert.ok(lengthOf(sub(hand, before)) / STEP < 3.5, `the wrist moves ${lengthOf(sub(hand, before)) / STEP} m/s against the shoulder at frame ${frame}`);
    before = hand;
    assert.ok(up.every(Number.isFinite));
  }
});
