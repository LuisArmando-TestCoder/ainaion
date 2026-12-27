import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STILL, steerIntent, type MoveCommand } from '../src/app/steering.ts';
import { dot, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { BANK, bankFor } from '../src/engine/physics/body-lean.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { rightOf, upOf, type Ground } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const DEGREE = Math.PI / 180;
const FLAT: Ground = { under: () => ({ radius: 420 }) };
const START: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const NORTH: Vec3 = [0, 1, 0];
const STRAIGHT_SECONDS = 3;
const SETTLED_SECONDS = 1.5;
const MOST_STRIDE_ROCK = 10;
const TURN_SECONDS = 3;
const DEEPEST_BANK = 9;
const QUICKEST_BANK = 180;

function bankOf(simulation: Simulation): number {
  const body = simulation.body();
  const up = upOf(simulation.walker());
  const shoulders = sub(body.shoulderR, body.shoulderL);
  const side = Math.sign(dot(shoulders, rightOf(simulation.walker())));
  return (-side * Math.atan2(dot(shoulders, up), Math.hypot(...tangentPart(shoulders, up)))) / DEGREE;
}

interface Banking {
  readonly deepest: number;
  readonly quickest: number;
  readonly strideRock: number;
}

function sharpTurn(command: MoveCommand): Banking {
  const simulation = createSimulation(FLAT, START, EAST);
  let before = 0;
  let deepest = 0;
  let quickest = 0;
  let strideRock = 0;
  for (let t = 0; t < STRAIGHT_SECONDS + TURN_SECONDS; t += STEP) {
    simulation.step(steerIntent(command, t < STRAIGHT_SECONDS ? EAST : NORTH, simulation.walker()), STEP);
    const bank = bankOf(simulation);
    if (t > SETTLED_SECONDS && t <= STRAIGHT_SECONDS) strideRock = Math.max(strideRock, Math.abs(bank));
    if (t > STRAIGHT_SECONDS) {
      deepest = Math.max(deepest, Math.abs(bank));
      quickest = Math.max(quickest, Math.abs(bank - before) / STEP);
    }
    before = bank;
  }
  return { deepest, quickest, strideRock };
}

const PACES: readonly { readonly name: string; readonly command: MoveCommand }[] = [
  { name: 'walking', command: { ...STILL, ahead: 1, walking: true } },
  { name: 'jogging', command: { ...STILL, ahead: 1 } },
  { name: 'sprinting', command: { ...STILL, ahead: 1, sprinting: true } },
];

for (const pace of PACES) test(`${pace.name} through a sharp turn banks the torso gently and without a jerk`, () => {
  const banking = sharpTurn(pace.command);
  assert.ok(banking.strideRock < MOST_STRIDE_ROCK, `running straight the shoulders rocked ${banking.strideRock.toFixed(1)} degrees`);
  assert.ok(banking.deepest < DEEPEST_BANK + banking.strideRock, `the torso banked ${(banking.deepest - banking.strideRock).toFixed(1)} degrees beyond the stride's own rock`);
  assert.ok(banking.quickest < QUICKEST_BANK, `the bank changed at ${banking.quickest.toFixed(0)} degrees a second`);
});

test('the bank grows with speed and turn rate, never past its cap, and mirrors left and right', () => {
  const rates = Array.from({ length: 40 }, (_, index) => index * 0.1);
  rates.slice(1).forEach((rate, index) => assert.ok(bankFor(rate, 2) >= bankFor(rates[index]!, 2)));
  rates.forEach((rate) => {
    assert.ok(Math.abs(bankFor(rate, 3.25)) <= BANK.most);
    assert.equal(bankFor(-rate, 2), -bankFor(rate, 2));
  });
  assert.equal(bankFor(0, 3), 0);
  assert.equal(bankFor(3, 0), 0);
});

test('the torso banks into the turn, not out of it', () => {
  const simulation = createSimulation(FLAT, START, EAST);
  let inward = 0;
  for (let t = 0; t < 5; t += STEP) {
    simulation.step({ forward: 1.7, turn: 0.6 }, STEP);
    if (t < 2) continue;
    inward += bankOf(simulation) * STEP;
  }
  assert.ok(inward / 3 > 1, `the torso banked ${(inward / 3).toFixed(1)} degrees toward the inside of a right turn`);
});
