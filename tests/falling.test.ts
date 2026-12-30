/** @central The free fall: the air holds up the body by the pose it really has, the one gravity pulls it, it turns no harder than the air lets it, and the moves open, end where they began and leave time for the ground. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anglesOf, FALL_SHAPES, type FallShapeName, type LandingKind, LANDINGS, shapedBody } from '../src/engine/anim/index.ts';
import { JOINTS, worstExcess } from '../src/engine/body/index.ts';
import { fastestJoint } from '../src/engine/body/joint-speeds.ts';
import { liftingWork, massPulling, strengthAt } from '../src/engine/gravity/index.ts';
import { cross, dot, length, normalize, sub, turnedApart, type Vec3 } from '../src/engine/math/index.ts';
import { AIR_MOVE_NAMES, AIR_MOVES, alongMove, dragOn, type FallAsk, FREE_FALLING, flownClean, FREE_FALL, heaviness, isOpen, leaning, moveFor, NO_FLOW, roundsFor, stepFreeFall, timeToGround, turnedPose, twistFrom } from '../src/engine/physics/index.ts';
import { AIR, airDensityAt } from '../src/engine/world/index.ts';
import { type Asking, BARE_LAND, BARE_WORLD, droppedFrom, fallsFor, STEP } from './falling-body.ts';
import { mostForced } from './support/glider-outing.ts';

const UP: Vec3 = [0, 1, 0];
const AHEAD: Vec3 = [0, 0, 1];
const WEIGHT = FREE_FALL.kilograms * 9.8;
const held = (shape: FallShapeName, degrees: number) => turnedPose(shapedBody(anglesOf(shape)), leaning(UP, AHEAD, (degrees * Math.PI) / 180, 0));

function fastestFall(shape: FallShapeName, degrees: number): number {
  let [slow, fast] = [1, 300];
  for (let halving = 0; halving < 40; halving++) {
    const speed = (slow + fast) / 2;
    const { force } = dragOn(held(shape, degrees), [0, 0, 0], { through: [0, -speed, 0], spin: [0, 0, 0] }, AIR.atTheSea);
    if (force[1] > WEIGHT) fast = speed;
    else slow = speed;
  }
  return slow;
}

test('a body falls as fast as a skydiver does, by its pose alone', () => {
  const spread = fastestFall('spread', 90);
  const arrow = fastestFall('arrow', 180);
  assert.ok(spread > 50 && spread < 60, `belly to the wind at ${spread.toFixed(1)} m/s`);
  assert.ok(arrow > 80 && arrow < 100, `head first at ${arrow.toFixed(1)} m/s`);
  assert.ok(fastestFall('track', 116) > spread && fastestFall('ready', 0) > spread);
});

test('the air never pushes a falling body along, only against its way', () => {
  for (const shape of Object.keys(FALL_SHAPES) as FallShapeName[]) {
    for (const degrees of [0, 45, 90, 135, 180]) {
      const through: Vec3 = [3, -50, 8];
      assert.ok(dot(dragOn(held(shape, degrees), [0, 0, 0], { through, spin: [0, 0, 0] }, 1).force, through) < 0, `${shape} at ${degrees}`);
    }
  }
});

test('a tilted body glides the way it leans', () => {
  const { force } = dragOn(held('track', 116), [0, 0, 0], { through: [0, -50, 0], spin: [0, 0, 0] }, 1.2);
  assert.ok(force[2] > 0.15 * force[1]);
});

test('drawn up small a body is easier to turn than spread out', () => {
  assert.ok(heaviness(shapedBody(anglesOf('tuck')), [1, 0, 0]) < 0.5 * heaviness(shapedBody(anglesOf('spread')), [1, 0, 0]));
});

test('every shape stays within the joints', () => {
  for (const shape of Object.keys(FALL_SHAPES) as FallShapeName[]) {
    const pose = shapedBody(anglesOf(shape));
    assert.ok(worstExcess(pose).degrees < 1, `${shape} bends ${worstExcess(pose).degrees.toFixed(1)} degrees too far`);
    assert.ok(JOINTS.every((joint) => pose[joint].every(Number.isFinite)));
  }
});

test('air thins by the work it takes to lift it against the one gravity', () => {
  const earth = massPulling([0, 0, 0], 6_371_000, 9.8);
  assert.equal(airDensityAt(earth, earth.radius, earth.radius), AIR.atTheSea);
  assert.ok(Math.abs(airDensityAt(earth, earth.radius, earth.radius + 8440) / AIR.atTheSea - Math.exp(-1)) < 0.01);
  const [low, high] = [4600, 4601];
  assert.ok(Math.abs(liftingWork(BARE_WORLD, low, high) - strengthAt(BARE_WORLD, 4600.5)) < 1e-3);
  assert.equal(airDensityAt(BARE_WORLD, 4600, 4000), AIR.atTheSea);
});

test('nothing turns the body harder than the air it has to turn on', () => {
  const shape = shapedBody(anglesOf('spread'));
  const falls = (speed: number) => stepFreeFall({ at: [0, 5000, 0], velocity: [0, -speed, 0], turn: leaning(UP, AHEAD, 0, 0), spin: [0, 0, 0] }, shape, shape, { turn: leaning(UP, AHEAD, Math.PI, 0), spin: [0, 0, 0] }, { density: 1.2, wind: [0, 0, 0], pull: [0, -9.8, 0] }, STEP);
  for (const speed of [0, 10, 30, 60]) assert.ok(length(falls(speed).twist) <= twistFrom(0.6 * speed ** 2) + 1e-6);
  assert.ok(length(falls(60).body.spin) > 5 * length(falls(5).body.spin));
});

test('with no air and nothing asked the body falls by gravity alone', () => {
  const shape = shapedBody(anglesOf('spread'));
  let body = { at: [0, 5000, 0] as Vec3, velocity: [0, 0, 0] as Vec3, turn: leaning(UP, AHEAD, 1, 0), spin: [1, 0, 0] as Vec3 };
  for (let at = 0; at < 60; at++) ({ body } = stepFreeFall(body, shape, shape, null, { density: 0, wind: [0, 0, 0], pull: [0, -9.8, 0] }, STEP));
  assert.ok(Math.abs(body.velocity[1] + 9.8) < 1e-9);
  assert.deepEqual(body.spin, [1, 0, 0]);
});

test('the time left is right for a stone and for a body held up by the air', () => {
  assert.ok(Math.abs(timeToGround(490, 0, 9.8) - 10) < 1e-9);
  assert.equal(timeToGround(550, 55, 0), 10);
  assert.equal(timeToGround(-1, 5, 9.8), 0);
});

test('a jump and a short drop stay with the walker', () => {
  const simulation = droppedFrom(6);
  fallsFor(simulation, 2, undefined, (now) => assert.equal(now, null));
  assert.ok(simulation.walker().grounded);
});

function wholeFall(metres: number, asks?: Asking) {
  const simulation = droppedFrom(metres);
  let before = simulation.body();
  let [joints, bends, seconds, fastest, flattest] = [0, 0, 0, 0, Infinity];
  const arrival = { fallSpeed: 0, pitch: 0, seconds: 0 };
  let was: ReturnType<typeof simulation.falling.now> = null;
  while (!(simulation.walker().grounded && seconds > 1) && seconds < 400) {
    fallsFor(simulation, STEP / 2, () => asks?.(seconds, simulation.falling.now()) ?? {});
    seconds += STEP;
    const now = simulation.falling.now();
    if (now) {
      const { degreesPerSecond, top } = fastestJoint(before, simulation.body(), STEP);
      joints = Math.max(joints, degreesPerSecond / top);
      bends = Math.max(bends, mostForced({ simulation }).degrees);
      fastest = Math.max(fastest, length(now.velocity));
      if (now.landsIn > 4 && now.seconds > 8) flattest = Math.min(flattest, Math.abs(now.pitch - Math.PI / 2));
    } else if (was) Object.assign(arrival, { fallSpeed: simulation.walker().fallSpeed, pitch: simulation.walker().pitch, seconds });
    [before, was] = [simulation.body(), now];
  }
  return { simulation, joints, bends, seconds, fastest, flattest, arrival };
}

test('whoever asks nothing falls belly to the wind, stands up for the ground and lands', () => {
  const { simulation, joints, bends, fastest, flattest, arrival, seconds } = wholeFall(900);
  assert.ok(simulation.walker().grounded);
  assert.ok(fastest > 48 && fastest < 62, `${fastest.toFixed(1)} m/s`);
  assert.ok(flattest < 0.05);
  assert.ok(arrival.pitch < 0.35, `arrives leaning ${arrival.pitch.toFixed(2)}`);
  assert.ok(Math.abs(seconds - arrival.seconds - FREE_FALLING.handsBack) < 0.1);
  assert.ok(joints < 1.5 && bends < 3, `joints ${joints.toFixed(2)}, bends ${bends.toFixed(1)}`);
  assert.equal(simulation.walker().pitch, 0);
  assert.equal(simulation.falling.flow().clean, 0);
});

test('the fall from the sky lasts minutes under the real pull', () => {
  const simulation = droppedFrom(6200);
  let seconds = 0;
  while (!simulation.walker().grounded || seconds < 1) {
    simulation.step({ forward: 0, turn: 0 }, STEP);
    seconds += STEP;
  }
  assert.ok(seconds > 150 && seconds < 220, `${seconds.toFixed(0)} seconds`);
});

test('moves open after a while, come one after another, and end where they began', () => {
  const performed: string[] = [];
  let last: string | null = null;
  const asks: Asking = (seconds, now) => {
    const isIdle = now !== null && now.performing === null;
    const wanted = [[1, 0, false], [-1, 0, false], [0, 1, false], [-1, 0, true], [0, 0, true], [0, 1, true], [0, -1, true], [1, 0, true]] as const;
    const [pitch, bank, twists] = wanted[(now?.flow.clean ?? 0) % wanted.length]!;
    if (now?.performing && now.performing.name !== last) performed.push(now.performing.name);
    last = now?.performing?.name ?? null;
    if (now?.performing) assert.ok(now.seconds > FREE_FALLING.opens.after - STEP);
    return { pitch, bank, twists, performs: isIdle && Math.floor(seconds * 60) % 20 < 3 };
  };
  const { simulation, joints, bends, arrival } = wholeFall(2600, asks);
  assert.deepEqual(performed.slice(0, 8), ['front-flip', 'back-flip', 'roll-right', 'swan', 'pirouette', 'cork-right', 'cork-left', 'comet']);
  assert.ok(simulation.falling.flow().clean > 8);
  assert.ok(joints < 1.6 && bends < 6, `joints ${joints.toFixed(2)}, bends ${bends.toFixed(1)}`);
  assert.ok(arrival.pitch < 0.6, `arrives leaning ${arrival.pitch.toFixed(2)}`);
  for (const name of AIR_MOVE_NAMES) assert.ok(length(turnedApart(alongMove(name, 0), alongMove(name, 1))) < 1e-6, `${name} ends askew`);
});

test('a held key draws a flip out, and a chain of moves gains turns', () => {
  let rounds = 0;
  fallsFor(droppedFrom(1500), 14, (seconds) => ({ performs: seconds > 6 }), (now) => (rounds = Math.max(rounds, now?.performing?.rounds ?? 0)));
  assert.equal(rounds, AIR_MOVES['front-flip'].most);
  const chained = flownClean(NO_FLOW, 'front-flip');
  assert.equal(roundsFor('back-flip', NO_FLOW), 1);
  assert.equal(roundsFor('back-flip', chained), 2);
  assert.equal(roundsFor('front-flip', chained), 1, 'the same move again gains nothing');
});

test('a move that is still shut gives way to a plain one', () => {
  assert.equal(moveFor({ ahead: 1, aside: 0, twists: true }, 0), 'front-flip');
  assert.equal(moveFor({ ahead: 1, aside: 0, twists: true }, AIR_MOVES.comet.opensAt), 'comet');
  assert.ok(AIR_MOVE_NAMES.some((name) => isOpen(name, 0)) && AIR_MOVE_NAMES.every((name) => isOpen(name, 7)));
});

test('leaning aside carries the body round to that side', () => {
  const simulation = droppedFrom(1500);
  fallsFor(simulation, 6);
  const before = simulation.walker();
  const right = normalize(cross(before.forward, normalize(before.position)));
  fallsFor(simulation, 0.8, () => ({ bank: 1 }));
  assert.ok(dot(sub(simulation.walker().forward, before.forward), right) > 0.1);
});

test('no fall begins where there is no open air', () => {
  const simulation = droppedFrom(300, { ...BARE_LAND, isOpenAir: () => false });
  fallsFor(simulation, 5, undefined, (now) => assert.equal(now, null));
});

test('a kept moment of a fall falls on in just the same way', () => {
  const simulation = droppedFrom(1500);
  fallsFor(simulation, 8, (seconds) => ({ performs: seconds > 7 }));
  const restore = simulation.keep();
  fallsFor(simulation, 1);
  const once = simulation.falling.now()!;
  restore();
  fallsFor(simulation, 1);
  assert.deepEqual(simulation.falling.now()!.performing, once.performing);
  assert.ok(length(sub(simulation.falling.now()!.velocity, once.velocity)) < 0.05);
});

test('a fall ends in a landing of its own: on the feet by itself, over the hands for whoever dives to the end', () => {
  const landed = (asks: Partial<FallAsk>): LandingKind | undefined => {
    const simulation = droppedFrom(700);
    let kind: LandingKind | undefined;
    fallsFor(simulation, 30, () => asks, () => {
      const { landing } = simulation.walker();
      if (landing && landing.stage !== 'reaching') kind ??= landing.kind;
    });
    return kind;
  };
  const byItself = landed({});
  assert.ok(byItself && LANDINGS[byItself].arrivesPitched === 0);
  assert.equal(landed({ pitch: 1 }), 'diveRoll');
});
