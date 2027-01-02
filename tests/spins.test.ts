/** @central A body that turns in the air winds up joint by joint and spends one momentum. The spins of the board and every trick of anim/board-tricks.ts are played on the simulated rider; a new trick is covered as soon as it is a row there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD_TRICK_NAMES, BOARD_TRICKS, type BoardTrickName } from '../src/engine/anim/board-tricks.ts';
import { TRICK_GESTURES, TRICK_STAGES } from '../src/engine/anim/trick-gestures.ts';
import { type BodyPose, LIMB, SIDES } from '../src/engine/body/anatomy.ts';
import { JOINT_LIMITS, limitExcess } from '../src/engine/body/joint-limits.ts';
import { massCentre } from '../src/engine/body/mass-centre.ts';
import { counterweighed, momentumOf, type SpinShape, upUnder, windings } from '../src/engine/mappings/rigging/index.ts';
import { foundIn, type Pose } from '../src/engine/math/pose.ts';
import { distanceBetween, length, mix, type Vec3 } from '../src/engine/math/vec3.ts';
import { hoverboardBody } from '../src/engine/physics/board-body.ts';
import { HOVER, NO_RIDER_ASK, OPEN_SHAPE, type RiderAsk, type RideState, setOff, SPIN_BUILD, stepRide } from '../src/engine/physics/hover-ride.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const EDGE: Ground = { under: (direction) => ({ radius: PLANET.radius + (direction[1] * PLANET.radius < 14 ? 24 : 0) }) };
const RADIUS = 420;
const FLAT = { gravity: 9.8, heightAt: () => RADIUS };
const TUCKED: SpinShape = { ...OPEN_SHAPE, inertia: OPEN_SHAPE.inertia.map((each) => each * 0.55) as unknown as Vec3 };
const SPINS = [{ axis: 0, ask: { throttle: 1, crouches: true } }, { axis: 1, ask: { steer: 1 } }, { axis: 2, ask: { steer: 1, crouches: true } }] as const;

function turning(ask: Partial<RiderAsk>, seconds: number, shapeAt: (seconds: number) => SpinShape): readonly RideState[] {
  const states: RideState[] = [{ ...setOff([0, RADIUS + 60, 0], [0, 0, 1], [0, 0, 13]), airFor: HOVER.air.from }];
  for (let t = 0; t < seconds; t += STEP) states.push(stepRide(states.at(-1)!, { ...NO_RIDER_ASK, ...ask, shape: shapeAt(t) }, FLAT, STEP).state);
  return states;
}

test('a spin winds the joints one after the other, head first, and none passes its lock', () => {
  for (const { axis, ask } of SPINS) {
    const states = turning(ask, 1.2, () => OPEN_SHAPE);
    const hinges = SPIN_BUILD.hinges[axis];
    const halfWoundAt = hinges.map(({ least, most }, joint) => states.findIndex(({ winding }) => {
      const turn = windings(winding)[axis][joint]!;
      assert.ok(turn <= most + 1e-9 && turn >= least - 1e-9);
      return Math.abs(turn) > 0.5 * (turn < 0 ? -least : most);
    }));
    assert.ok(halfWoundAt.every((at, joint) => at > (halfWoundAt[joint - 1] ?? 0)), `axis ${axis} winds at ${halfWoundAt}`);
  }
});

test('whoever draws in spins faster with the same momentum, and slows down again when they open', () => {
  for (const { axis, ask } of SPINS) {
    const states = turning(ask, 2.4, (t) => (t > 1 && t < 1.7 ? TUCKED : OPEN_SHAPE));
    const rateAt = (seconds: number): number => Math.abs(states[Math.round(seconds / STEP)]!.spin[axis]);
    const momentumAt = (seconds: number, shape: SpinShape): number => momentumOf(states[Math.round(seconds / STEP)]!.spin, shape)[axis];
    assert.ok(rateAt(1.6) > rateAt(0.95) * 1.6 && rateAt(2.3) < rateAt(1.6) * 0.65);
    assert.ok(Math.abs(momentumAt(1.6, TUCKED) / momentumAt(0.95, OPEN_SHAPE) - 1) < 0.02);
  }
});

test('every trick is told in all its stages, in order, and every beat moves something', () => {
  for (const name of BOARD_TRICK_NAMES) {
    const beats = TRICK_STAGES.flatMap((stage) => {
      assert.ok(TRICK_GESTURES[name][stage].length > 0, `${name} never ${stage}`);
      return [...TRICK_GESTURES[name][stage]];
    });
    assert.ok(beats.every(({ by }, index) => by > (beats[index - 1]?.by ?? 0) && by < 1), `${name} is out of order`);
    assert.ok(beats.every((beat) => Object.keys(beat).length > 1), `${name} has an idle beat`);
  }
});

interface Seen {
  readonly body: BodyPose;
  readonly board: Pose;
  readonly walker: Vec3;
}

function performed(name: BoardTrickName): readonly Seen[] {
  const names = BOARD_TRICK_NAMES as BoardTrickName[];
  const all = names.splice(0, names.length, name);
  const simulation: Simulation = createSimulation(EDGE, [0, 0, 1], [0, 1, 0]);
  simulation.boarding.give();
  simulation.turnRide();
  const seen: Seen[] = [];
  for (let t = 0; t < 12; t += STEP) {
    simulation.step({ forward: 0, turn: 0, rider: { ...NO_RIDER_ASK, throttle: t > 1.5 ? 1 : 0 } }, STEP);
    if (simulation.boarding.now()?.flies === name) seen.push({ body: simulation.body(), board: simulation.boarding.placed(), walker: simulation.walker().position });
    else if (seen.length > 0) break;
  }
  names.splice(0, names.length, ...all);
  return seen;
}

const SPUN: readonly Partial<RiderAsk>[] = [{ steer: 1 }, { steer: -1 }, { throttle: 1, crouches: true }, { throttle: -1, crouches: true }];
const SETTLED = 60;

function spun(ask: Partial<RiderAsk>): readonly Seen[] {
  const simulation = createSimulation(EDGE, [0, 0, 1], [0, 1, 0]);
  simulation.boarding.give();
  simulation.turnRide();
  const seen: Seen[] = [];
  for (let t = 0; t < 12 && seen.length < 110; t += STEP) {
    const isAloft = simulation.boarding.now()?.isAloft === true;
    simulation.step({ forward: 0, turn: 0, rider: { ...NO_RIDER_ASK, ...(isAloft ? ask : { throttle: t > 1.5 ? 1 : 0 }) } }, STEP);
    if (isAloft) seen.push({ body: simulation.body(), board: simulation.boarding.placed(), walker: simulation.walker().position });
  }
  return seen;
}

test('in a spin one hand has the middle of a side edge, and the other arm is up and keeps the weight over the board', () => {
  for (const ask of SPUN) {
    const settled = spun(ask).slice(SETTLED);
    assert.ok(settled.length > 30);
    settled.forEach(({ body, board }) => {
      const [left, right] = [foundIn(board, body.handL), foundIn(board, body.handR)];
      const [held, free, side] = hoverboardBody.outside(left, 2) < hoverboardBody.outside(right, 2) ? [left, right, 'R' as const] : [right, left, 'L' as const];
      const said = JSON.stringify(ask);
      assert.ok(hoverboardBody.outside(held, 2) < 0.04 && hoverboardBody.outside(held, 2) > -0.02, `${said}: the hand is ${hoverboardBody.outside(held, 2)} m off the edge`);
      assert.ok(Math.abs(held[0]) > 0.08 && Math.abs(held[2]) < 0.14, `${said}: it holds ${held}`);
      assert.ok(free[1] > foundIn(board, body[`shoulder${side}`])[1] + 0.25, `${said}: the free arm hangs`);
      const [aside, , along] = foundIn(board, massCentre(body));
      assert.ok(Math.hypot(aside, along) < 0.07, `${said}: the weight is ${Math.hypot(aside, along)} m off the middle`);
    });
  }
});

test('free limbs lean away from the weight by just as much as it takes, and say what is left for the trunk', () => {
  const limbs = [{ pivot: [0.2, 1, 0], weighs: 0.05, reaches: 0.3 }, { pivot: [-0.2, 1, 0], weighs: 0.05, reaches: 0.3 }] as const;
  const standing = { over: [0, 0, 0], up: [0, 1, 0] } as const;
  const shifted = (x: number): ReturnType<typeof counterweighed> => counterweighed([[[x, 1, 0], 0.9]], limbs, standing);
  assert.ok(distanceBetween(shifted(0).toward[0]!, [0, 1, 0]) < 1e-9 && length(shifted(0).left) < 1e-9);
  const [some, much] = [shifted(0.01), shifted(0.5)];
  assert.ok(some.toward[0]![0] < -0.2 && much.toward[0]![0] < some.toward[0]![0] && much.toward[0]![1] > 0.5);
  for (const [x, { toward, left }] of [[0.01, some], [0.5, much]] as const) assert.ok(Math.abs(0.9 * x + 2 * 0.05 * 0.3 * toward[0]![0] - left[0]) < 1e-9);
  assert.ok(upUnder([0, 1, 0], [3, 0, 0], 9.8)[0] > 0.25);
});

const soleDepth = ({ body, board }: Seen): number => Math.min(...SIDES.flatMap((side) => [0, 0.5, 1].map((share) => hoverboardBody.outside(foundIn(board, mix(body[`ankle${side}`], body[`toe${side}`], share)), 2))));
const stride = ({ body }: Seen): number => distanceBetween(body.ankleL, body.ankleR);
const gapUnder = ({ body, board }: Seen): number => Math.min(...SIDES.map((side) => distanceBetween(foundIn(board, body[`ankle${side}`]), [0, 0, 0])));
const LEAST_DEPTH = -0.012;

test('in every trick no foot goes into the board, no joint passes its limit and the feet stay on a board that is held', () => {
  for (const name of BOARD_TRICK_NAMES) {
    const seen = performed(name);
    assert.ok(seen.length > 20, `${name} is not flown`);
    const turnsBelow = BOARD_TRICKS[name].deck.length > 0;
    seen.forEach((moment, index) => {
      const at = `${name} at ${(index / seen.length).toFixed(2)}`;
      assert.ok(soleDepth(moment) > LEAST_DEPTH, `${at}: a foot is ${-soleDepth(moment)} m inside the board`);
      assert.ok(JOINT_LIMITS.every((limit) => limitExcess(moment.body, limit) < 1), `${at}: a joint is past its limit`);
      if (!turnsBelow) SIDES.forEach((side) => assert.ok(Math.abs(foundIn(moment.board, moment.body[`ankle${side}`])[0]) < 0.14, `${at}: the foot slides off the board`));
    });
  }
});

test('a kicked board turns between feet that have spread and drawn up', () => {
  for (const name of ['Ghetto Bird', 'Casper Flip 360 Flip'] as const) {
    const seen = performed(name);
    assert.ok(Math.max(...seen.map(stride)) > stride(seen[0]!) + 0.25, `${name}: the legs do not spread`);
    assert.ok(Math.max(...seen.map(gapUnder)) > LIMB.ankleHeight + 0.25, `${name}: the board has no room`);
  }
});
