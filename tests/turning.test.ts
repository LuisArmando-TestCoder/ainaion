import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIDES, type BodyPose, type Side } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { normalize, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { worldTarget } from '../src/engine/physics/posture.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { createTurnState, signedAngle, steered, stepTurning, TURNING, type TurnState } from '../src/engine/physics/turning.ts';
import { createWalker, stepWalker, upOf, type Ground, type WalkerIntent, type WalkerState } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const RADIUS = 420;
const FLAT: Ground = { under: () => ({ radius: RADIUS }) };
const START: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const DEGREE = Math.PI / 180;
const HELD_DRIFT = 1e-6;
const TOE_OUT = 12 * DEGREE;
const TARGET_EXCESS = 15;
const HELD_SPIN = 0.01 * DEGREE;
const WALKING_SLIDE = 0.004;
const WALKING_SPIN = 0.5 * DEGREE;

interface Frame {
  readonly walker: WalkerState;
  readonly turn: TurnState;
  readonly pose: BodyPose;
  readonly headTurn: number;
  readonly restingToeOut: Readonly<Record<Side, number>>;
}

function simulate(seconds: number, intentAt: (t: number) => WalkerIntent): Frame[] {
  let walker = createWalker(START, EAST, FLAT);
  let turn = createTurnState(worldTarget(walker, FLAT), walker, FLAT);
  const frames: Frame[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    walker = stepWalker(walker, steered(intentAt(t), turn, walker), STEP, FLAT).state;
    const target = worldTarget(walker, FLAT);
    const stepped = stepTurning(turn, target, walker, STEP, FLAT);
    turn = stepped.state;
    const toeOut = (side: Side): number => signedAngle(walker.forward, tangentPart(sub(target[`toe${side}`], target[`ankle${side}`]), upOf(walker)), upOf(walker));
    frames.push({ walker, turn, pose: stepped.pose, headTurn: stepped.headTurn, restingToeOut: { L: toeOut('L'), R: toeOut('R') } });
  }
  return frames;
}

const footYaw = (frame: Frame, side: Side): Vec3 => normalize(tangentPart(sub(frame.pose[`toe${side}`], frame.pose[`ankle${side}`]), upOf(frame.walker)));

function heldMotion(frames: readonly Frame[]): { slide: number; spin: number } {
  let slide = 0;
  let spin = 0;
  frames.slice(1).forEach((frame, index) => {
    const before = frames[index]!;
    SIDES.filter((side) => frame.turn.feet[side].mode === 'held' && before.turn.feet[side].mode === 'held').forEach((side) => {
      const up = upOf(frame.walker);
      slide = Math.max(slide, Math.hypot(...tangentPart(sub(frame.pose[`toe${side}`], before.pose[`toe${side}`]), up)));
      spin = Math.max(spin, Math.abs(signedAngle(footYaw(before, side), footYaw(frame, side), up)));
    });
  });
  return { slide, spin };
}

const turningInPlace = (): Frame[] => simulate(4, (t) => ({ forward: 0, turn: t < 3 ? 1 : 0 }));
const walkingACurve = (): Frame[] => simulate(6, () => ({ forward: 1, turn: 0.7 }));

test('a planted foot neither slides nor spins while the being turns in place', () => {
  const motion = heldMotion(turningInPlace());
  assert.ok(motion.slide <= HELD_DRIFT, `a planted foot slid ${(motion.slide * 1000).toFixed(3)} mm in a step`);
  assert.ok(motion.spin <= HELD_SPIN, `a planted foot spun ${(motion.spin / DEGREE).toFixed(4)} degrees in a step`);
});

test('a planted foot neither slides nor spins while walking a curve', () => {
  const motion = heldMotion(walkingACurve());
  assert.ok(motion.slide <= WALKING_SLIDE, `a planted foot slid ${(motion.slide * 1000).toFixed(2)} mm in a step`);
  assert.ok(motion.spin <= WALKING_SPIN, `a planted foot spun ${(motion.spin / DEGREE).toFixed(3)} degrees in a step`);
});

test('turning in place is done with steps from both feet, one at a time', () => {
  const frames = turningInPlace();
  const stepsBy = (side: Side): number => frames.slice(1).filter((frame, index) => frame.turn.feet[side].mode === 'stepping' && frames[index]!.turn.feet[side].mode === 'held').length;
  assert.ok(stepsBy('L') >= 2 && stepsBy('R') >= 2, `left stepped ${stepsBy('L')} times, right ${stepsBy('R')} times`);
  assert.equal(frames.some((frame) => frame.turn.feet.L.mode === 'stepping' && frame.turn.feet.R.mode === 'stepping'), false, 'both feet were in the air');
});

test('the head leads a turn, then the chest, then the pelvis', () => {
  const frames = turningInPlace().filter((_, index) => index > 20 && index < 170);
  frames.forEach((frame) => {
    const up = upOf(frame.walker);
    const behind = (part: 'head' | 'chest' | 'pelvis'): number => Math.abs(signedAngle(frame.walker.forward, frame.turn.facing[part], up));
    assert.ok(behind('head') <= behind('chest') + 1e-9 && behind('chest') <= behind('pelvis') + 1e-9, `head ${behind('head').toFixed(3)}, chest ${behind('chest').toFixed(3)}, pelvis ${behind('pelvis').toFixed(3)}`);
  });
});

test('the pelvis never turns faster than a person can, and ends up facing the new way', () => {
  const frames = turningInPlace();
  frames.slice(1).forEach((frame, index) => {
    const rate = Math.abs(signedAngle(frames[index]!.turn.facing.pelvis, frame.turn.facing.pelvis, upOf(frame.walker))) / STEP;
    assert.ok(rate <= TURNING.pelvisTurnRate + 1e-6, `the pelvis turned at ${rate.toFixed(2)} rad/s`);
  });
  const last = frames.at(-1)!;
  assert.ok(Math.abs(signedAngle(last.walker.forward, last.turn.facing.pelvis, upOf(last.walker))) < 5 * DEGREE);
  SIDES.forEach((side) => assert.ok(Math.abs(signedAngle(last.walker.forward, footYaw(last, side), upOf(last.walker))) < TURNING.stepYaw + TOE_OUT, `${side} foot was left pointing the old way`));
});

test('twists stay inside the neck, spine and hip ranges and no joint is forced past its limit', () => {
  [...turningInPlace(), ...walkingACurve()].forEach((frame) => {
    const up = upOf(frame.walker);
    const { head, chest, pelvis } = frame.turn.facing;
    assert.ok(Math.abs(frame.headTurn) <= TURNING.neckTwist + 1e-9);
    assert.ok(Math.abs(signedAngle(pelvis, chest, up)) <= TURNING.spineTwist + 1e-9);
    assert.ok(Math.abs(signedAngle(chest, head, up)) <= TURNING.neckTwist + 1e-9);
    SIDES.filter((side) => frame.turn.feet[side].mode === 'held').forEach((side) => {
      const twist = Math.abs(signedAngle(pelvis, footYaw(frame, side), up) - frame.restingToeOut[side]);
      assert.ok(twist <= TURNING.footTwist + HELD_SPIN, `${side} hip twisted ${(twist / DEGREE).toFixed(1)} degrees from its resting angle`);
    });
    const excess = worstExcess(frame.pose).degrees;
    assert.ok(excess < TARGET_EXCESS, `a joint is ${excess.toFixed(1)} degrees past its limit`);
  });
});

test('legs keep their length while the feet hold their ground', () => {
  [...turningInPlace(), ...walkingACurve()].forEach((frame) => {
    SIDES.forEach((side) => {
      const hold = frame.turn.feet[side];
      const pulled = Math.hypot(...tangentPart(sub(frame.pose[`toe${side}`], hold.planted.toe), upOf(frame.walker)));
      if (hold.mode === 'held') assert.ok(pulled < 0.005, `${side} toe was pulled ${pulled.toFixed(3)} m off its hold`);
    });
  });
});

interface Creep {
  readonly slide: number;
  readonly spin: number;
}

function bodyCreep(seconds: number, intentAt: (t: number) => WalkerIntent): Creep {
  const simulation = createSimulation(FLAT, START, EAST);
  const anchors = new Map<Side, { readonly toe: Vec3; readonly yaw: Vec3 }>();
  let slide = 0;
  let spin = 0;
  for (let t = 0; t < seconds; t += STEP) {
    simulation.step(intentAt(t), STEP);
    const pose = simulation.body();
    const up = upOf(simulation.walker());
    const planted = simulation.plantedFeet();
    SIDES.forEach((side) => {
      if (!planted.includes(side)) return void anchors.delete(side);
      const toe = pose[`toe${side}`];
      const yaw = normalize(tangentPart(sub(toe, pose[`ankle${side}`]), up));
      const anchor = anchors.get(side);
      if (!anchor) return void anchors.set(side, { toe, yaw });
      slide = Math.max(slide, Math.hypot(...tangentPart(sub(toe, anchor.toe), up)));
      spin = Math.max(spin, Math.abs(signedAngle(anchor.yaw, yaw, up)));
    });
  }
  return { slide, spin };
}

const MOVES = [
  { name: 'turning in place', seconds: 4, intent: (t: number): WalkerIntent => ({ forward: 0, turn: t < 3 ? 1 : 0 }), slide: 0.001, spin: 0.5 * DEGREE },
  { name: 'walking a curve', seconds: 5, intent: (): WalkerIntent => ({ forward: 1, turn: 0.7 }), slide: 0.015, spin: 2 * DEGREE },
  { name: 'walking straight', seconds: 5, intent: (): WalkerIntent => ({ forward: 1, turn: 0 }), slide: 0.015, spin: 2 * DEGREE },
  { name: 'backing round a turn', seconds: 5, intent: (): WalkerIntent => ({ forward: -1, turn: -0.7 }), slide: 0.015, spin: 2 * DEGREE },
] as const;

for (const move of MOVES) test(`${move.name}, the physical body keeps each planted toe where it landed`, () => {
  const creep = bodyCreep(move.seconds, move.intent);
  assert.ok(creep.slide <= move.slide, `a planted toe crept ${(creep.slide * 1000).toFixed(1)} mm`);
  assert.ok(creep.spin <= move.spin, `a planted foot spun ${(creep.spin / DEGREE).toFixed(2)} degrees`);
});
