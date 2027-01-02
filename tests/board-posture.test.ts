/** @central The rider's body answers what the board does to it: the torso leans and the knees come together by a smoothstep of the acceleration, a landing presses the same posture down on a spring, and both add up within the limits of the joints. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ridingPose, type RideFeel } from '../src/engine/anim/riding-poses.ts';
import type { BodyPose } from '../src/engine/body/anatomy.ts';
import { JOINT_LIMITS, limitExcess } from '../src/engine/body/joint-limits.ts';
import { distanceBetween, dot, length, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { UNDER_THE_FEET } from '../src/engine/physics/board-body.ts';
import { NO_RIDER_ASK } from '../src/engine/physics/hover-ride.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const EDGE = 30;
const STEADY: RideFeel = { plank: UNDER_THE_FEET, lead: 'L', pace: 0.6, lean: 0, sliding: 0, crouch: 0, aloft: 0, falling: 0, spinning: 0, braking: 0, pull: { left: 0, ahead: 0 }, pressed: 0, clearance: 0.5, wobble: 0, seconds: 0, trick: null, tricking: 0, folds: 0, winds: 0, alsoGrabs: null, busy: { L: false, R: false } };
const posed = (feel: Partial<RideFeel>): BodyPose => ridingPose({ ...STEADY, ...feel });
const trunkOf = ({ neck, belly }: BodyPose): Vec3 => normalize(sub(neck, belly));
const kneesApart = ({ kneeL, kneeR }: BodyPose): number => distanceBetween(kneeL, kneeR);
const mostBent = (pose: BodyPose): number => Math.max(...JOINT_LIMITS.map((limit) => limitExcess(pose, limit)));

test('the torso leans the way the acceleration points, and the knees come together, more the harder it is', () => {
  for (const lead of ['L', 'R'] as const) {
    const [still, half, full] = [0, 0.5, 1].map((ahead) => posed({ lead, pull: { left: 0, ahead } }));
    assert.ok(trunkOf(half!)[2] > trunkOf(still!)[2] + 0.1 && trunkOf(full!)[2] > trunkOf(half!)[2] + 0.1);
    assert.ok(trunkOf(posed({ lead, pull: { left: 0, ahead: -1 } }))[2] < trunkOf(still!)[2] - 0.2);
    assert.ok(trunkOf(posed({ lead, pull: { left: 1, ahead: 0 } }))[0] > trunkOf(still!)[0] + 0.1);
    assert.ok(trunkOf(posed({ lead, pull: { left: -1, ahead: 0 } }))[0] < trunkOf(still!)[0] - 0.1);
    assert.ok(kneesApart(half!) < kneesApart(still!) - 0.04);
  }
});

test('a landing in a turn shows both at once, and bends no joint too far', () => {
  for (const pressed of [-0.5, 0, 0.6, 1.5]) for (const left of [-1, 0, 1]) for (const ahead of [-1, 0, 1]) assert.ok(mostBent(posed({ pressed, pull: { left, ahead }, lean: left * 0.5 })) < 1);
  const [turning, landing, both] = [{ pull: { left: 1, ahead: 0 } }, { pressed: 1 }, { pull: { left: 1, ahead: 0 }, pressed: 1 }].map(posed);
  const upright = (pose: BodyPose): number => trunkOf(pose)[1];
  assert.ok(upright(both!) < upright(turning!) && upright(both!) < upright(landing!));
});

test('off a ledge the body is pressed down, swings back past its stance and settles, and leans only while the board quickens', () => {
  const ground: Ground = { under: (direction) => ({ radius: PLANET.radius + (direction[1] * PLANET.radius < EDGE ? 2 : 0) }) };
  const simulation = createSimulation(ground, [0, 0, 1], [0, 1, 0]);
  simulation.boarding.give();
  simulation.step({ forward: 0, turn: 0 }, STEP);
  simulation.turnRide();
  for (let second = 0; second < 1.5; second += STEP) simulation.step({ forward: 0, turn: 0 }, STEP);
  const tipped: { readonly tip: number; readonly knees: number; readonly high: number }[] = [];
  for (let second = 0; second < 7.5; second += STEP) {
    simulation.step({ forward: 0, turn: 0, rider: { ...NO_RIDER_ASK, throttle: 1 } }, STEP);
    const body = simulation.body();
    tipped.push({ tip: Math.acos(dot(trunkOf(body), normalize(simulation.walker().position))), knees: kneesApart(body), high: length(simulation.walker().position) - PLANET.radius });
  }
  const lands = tipped.findLastIndex(({ high }) => high > 1);
  const [quickening, steady, after, last] = [tipped[130]!, tipped[Math.round(3.9 * 60)]!, tipped.slice(lands, lands + 60), tipped.at(-1)!];
  assert.ok(lands > 240 && quickening.tip > steady.tip + 0.12 && quickening.knees < steady.knees - 0.04);
  assert.ok(Math.max(...after.map(({ tip }) => tip)) > last.tip + 0.2 && Math.min(...after.map(({ tip }) => tip)) < last.tip - 0.03, 'pressed down, then past the stance');
  assert.ok(Math.min(...after.map(({ knees }) => knees)) < last.knees - 0.08);
  assert.ok(Math.abs(last.tip - steady.tip) < 0.05);
});
