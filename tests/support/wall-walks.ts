import assert from 'node:assert/strict';
import { type Side, SIDES, sideSign } from '../../src/engine/body/anatomy.ts';
import { standingFrame } from '../../src/engine/anim/dodging.ts';
import { add, distanceBetween, scale, type Vec3 } from '../../src/engine/math/index.ts';
import { createBracing } from '../../src/engine/physics/bracing.ts';
import { createBrushing } from '../../src/engine/physics/brushing.ts';
import { createFending } from '../../src/engine/physics/fending.ts';
import { createSimulation, type Ground, PACES } from '../../src/engine/physics/index.ts';
import { solidIn } from '../../src/engine/physics/surface.ts';
import { createTouching, type HeldTouch } from '../../src/engine/physics/touching.ts';
import { type ArmFrame, armTurnsBetween, type Shown, tremblingArms } from './arm-turns.ts';

const TICK = 1 / 60;
const REST_TICKS = 60;
export const SETTLED_TICKS = 120;
const JUDGED = { heights: [1.1, 1.3], asides: [0.05, 0.12, 0.2], within: 0.45 } as const;
const LEAST_STROKED = 0.6;
const MOST_MISSED = 0.05;
const SAME_HOLD = 0.002;
const LEAST_STEPS = 4;

export interface Walked {
  readonly frames: readonly ArmFrame[];
  readonly held: readonly Readonly<Record<Side, HeldTouch | null>>[];
  readonly simulation: ReturnType<typeof createSimulation>;
  readonly stoppedFor: number;
}

export function walked(ground: Ground, from: Vec3, toward: Vec3, ticks: number): Walked {
  const bracing = createBracing();
  const touching = createTouching([createFending(), bracing, createBrushing()]);
  const simulation = createSimulation(ground, from, toward, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, bracing, touching);
  let before: Shown = { body: simulation.body(), hands: simulation.hands() };
  const held: Readonly<Record<Side, HeldTouch | null>>[] = [];
  let stoppedFor = 0;
  const frames = Array.from({ length: ticks }, (): ArmFrame => {
    simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
    const now = { body: simulation.body(), hands: simulation.hands() };
    const turns = armTurnsBetween(before, now, TICK);
    before = now;
    stoppedFor = simulation.walker().blocked ? stoppedFor + 1 : 0;
    const holds = { L: touching.held('handL'), R: touching.held('handR') };
    held.push(holds);
    return { turns, isTouching: (side) => holds[side] !== null };
  });
  return { frames, held, simulation, stoppedFor };
}

export function isWallWithinReach({ simulation }: Walked): boolean {
  const { position, forward } = simulation.walker();
  const { up, right } = standingFrame(position, forward);
  const isSolid = solidIn(simulation.ground);
  return SIDES.some((side) => JUDGED.asides.some((aside) => JUDGED.heights.every((height) => isSolid(add(position, add(scale(up, height), add(scale(right, sideSign(side) * aside), scale(forward, JUDGED.within))))))));
}

const resting = ({ held }: Walked): Walked['held'] => held.slice(-REST_TICKS);

export const assertNoArmTrembles = ({ frames }: Walked): void => assert.deepEqual(tremblingArms(frames), []);

export const assertHandRests = (walk: Walked): void => assert.ok(resting(walk).every((hands) => SIDES.some((side) => hands[side] !== null)), 'no hand lies at the wall');

export function assertRestingHandsLie(walk: Walked): void {
  const worst = Math.max(0, ...resting(walk).flatMap((hands) => SIDES.flatMap((side) => (hands[side] ? [hands[side].miss] : []))));
  assert.ok(worst < MOST_MISSED, `a hand hung ${(worst * 100).toFixed(1)} cm from the wall`);
}

export function assertFendsOff(walk: Walked): void {
  assertNoArmTrembles(walk);
  assertHandRests(walk);
  assertRestingHandsLie(walk);
}

export function assertStrokes({ held }: Walked): void {
  const stroked = held.filter((hands) => SIDES.some((side) => hands[side] !== null && hands[side].share >= 1 && hands[side].miss < MOST_MISSED));
  assert.ok(stroked.length > LEAST_STROKED * held.length, `${stroked.length} of ${held.length} frames`);
}

export function assertStepsAlong({ held }: Walked): void {
  const rests = SIDES.flatMap((side) => held.map((hands) => hands[side]).filter((touch) => touch !== null && touch.purpose === 'brace').map((touch) => touch!));
  const places = rests.filter((touch, index) => index === 0 || distanceBetween(touch.at, rests[index - 1]!.at) > SAME_HOLD);
  const landedOn = places.filter(({ at }) => rests.some((touch) => !touch.isStepping && touch.share >= 1 && touch.miss < MOST_MISSED && distanceBetween(touch.at, at) < SAME_HOLD));
  assert.ok(places.length >= LEAST_STEPS, `only ${places.length} holds`);
  assert.ok(landedOn.length >= places.length - 1, `landed on ${landedOn.length} of ${places.length} holds`);
}
