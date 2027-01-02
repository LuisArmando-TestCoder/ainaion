/** @central A whole outing with the hoverboard: getting on and off, the hands while riding, tricks, and a flight that begins and ends on the board. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { handMisses, GRABS, type GrabName, type RideFeel, ridingPose } from '../src/engine/anim/riding-poses.ts';
import { type BodyPose, JOINTS, LIMB } from '../src/engine/body/anatomy.ts';
import { JOINT_LIMITS, limitExcess } from '../src/engine/body/joint-limits.ts';
import { distanceBetween, dot, length, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { hoverboardBody, UNDER_THE_FEET } from '../src/engine/physics/board-body.ts';
import { createCarrying } from '../src/engine/physics/carrying.ts';
import { createGliding } from '../src/engine/physics/gliding.ts';
import { HOVER, NO_RIDER_ASK, type RiderAsk } from '../src/engine/physics/hover-ride.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { CHAPTER_SIGNS } from '../src/engine/world/index.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const NORTH: Vec3 = [0, 1, 0];
const START: Vec3 = [0, 0, PLANET.radius];
const FLAT: Ground = { under: () => ({ radius: PLANET.radius }) };
const CLIFF: Ground = { under: (direction) => ({ radius: PLANET.radius + (direction[1] * PLANET.radius < 60 && direction[2] > 0 ? 14 : 0) }) };

interface Rider {
  readonly simulation: Simulation;
  readonly go: (seconds: number, rider?: Partial<RiderAsk>, each?: () => void) => void;
}

function riderOn(ground: Ground, hasGlider = false): Rider {
  const gliding = createGliding(null);
  if (hasGlider) gliding.give();
  const simulation = createSimulation(ground, normalize(START), NORTH, undefined, undefined, undefined, gliding);
  simulation.boarding.give();
  simulation.book.give({ isBound: true, sheet: 0, chapters: CHAPTER_SIGNS });
  return {
    simulation,
    go: (seconds, rider = {}, each) => {
      for (let t = 0; t < seconds; t += STEP) {
        simulation.step({ forward: 0, turn: 0, rider: { ...NO_RIDER_ASK, ...rider } }, STEP);
        each?.();
      }
    },
  };
}

const mostBent = (body: BodyPose): number => Math.max(...JOINT_LIMITS.map((limit) => limitExcess(body, limit)));
const speedOf = ({ simulation }: Rider): number => simulation.boarding.now()?.speed ?? 0;
const heightOf = ({ simulation }: Rider): number => length(simulation.walker().position) - PLANET.radius;

test('getting on, riding and getting off is one motion, and no joint ever leaves its limits or jumps', () => {
  const rider = riderOn(FLAT);
  rider.go(0.5);
  assert.ok(rider.simulation.turnRide());
  let before = rider.simulation.body();
  let moved = rider.simulation.walker().position;
  const each = (): void => {
    const body = rider.simulation.body();
    const way = rider.simulation.walker().position.map((value, axis) => value - moved[axis]!);
    JOINTS.forEach((joint) => {
      const apart = distanceBetween(body[joint], before[joint].map((value, axis) => value + way[axis]!) as unknown as Vec3);
      assert.ok(apart < 0.16, `${joint} jumps ${apart.toFixed(2)} m`);
    });
    assert.ok(mostBent(body) < 1, `a joint is ${mostBent(body).toFixed(1)} degrees over its limit`);
    [before, moved] = [body, rider.simulation.walker().position];
  };
  rider.go(3, { throttle: 1 }, each);
  rider.go(1.2, { throttle: 1, steer: 1, slides: true }, each);
  rider.go(1, { throttle: 1, crouches: true }, each);
  rider.go(1, { throttle: 1 }, each);
  assert.ok(speedOf(rider) > 15);
  assert.ok(rider.simulation.turnRide());
  rider.go(6, {}, each);
  assert.equal(rider.simulation.boarding.stage(), 'belt');
  assert.ok(rider.simulation.isOnFoot() && heightOf(rider) < 0.05);
});

test('opening the book or the glider on the way costs no speed', () => {
  const [plain, reading, winged] = [riderOn(FLAT), riderOn(FLAT), riderOn(FLAT, true)];
  for (const rider of [plain, reading, winged]) {
    rider.go(0.5);
    rider.simulation.turnRide();
    rider.go(3, { throttle: 1 });
  }
  assert.ok(reading.simulation.turnReading() && winged.simulation.turnWings());
  for (const rider of [plain, reading, winged]) rider.go(4, { throttle: 1 });
  assert.equal(reading.simulation.book.stage(), 'reading');
  assert.equal(winged.simulation.gliding.stage(), 'open');
  for (const rider of [reading, winged]) assert.ok(Math.abs(speedOf(rider) - speedOf(plain)) < 0.01, `${speedOf(rider).toFixed(1)} m/s instead of ${speedOf(plain).toFixed(1)}`);
});

test('the board goes into the left hand beside the book in the right, and each goes away for what needs its hand', () => {
  const { simulation, go } = riderOn(FLAT, true);
  go(0.5);
  simulation.turnBook();
  simulation.turnBoard();
  go(2);
  assert.deepEqual([simulation.book.stage(), simulation.boarding.stage()], ['hand', 'hand']);
  simulation.turnStaff();
  go(2);
  assert.deepEqual([simulation.book.stage(), simulation.boarding.stage(), simulation.gliding.stage()], ['hand', 'belt', 'hand']);
  simulation.turnReading();
  go(2);
  assert.deepEqual([simulation.book.stage(), simulation.gliding.stage()], ['reading', 'back']);
});

test('whoever asks last has the hand', () => {
  const held = { book: false, board: false };
  const thing = (name: 'book' | 'board', side: 'L' | 'R') => ({ name, claims: () => (held[name] ? [side] : []), putAway: () => void (held[name] = false) });
  const carrying = createCarrying([thing('book', 'R'), thing('board', 'R')]);
  held.book = true;
  carrying.keepApart();
  held.board = true;
  carrying.keepApart();
  assert.deepEqual(held, { book: false, board: true });
});

test('off a cliff with the wings open the ride becomes a flight with its speed, and lands on the board again', () => {
  const rider = riderOn(CLIFF, true);
  const { simulation } = rider;
  rider.go(0.5);
  simulation.turnRide();
  rider.go(1.5, { throttle: 1 });
  simulation.turnWings();
  let atTakingOff = 0;
  for (let t = 0; t < 8 && !simulation.gliding.isFlying(); t += STEP) {
    atTakingOff = speedOf(rider);
    rider.go(STEP / 2, { throttle: 1 });
  }
  assert.ok(simulation.gliding.isFlying() && !simulation.boarding.isRiding());
  const flying = length(simulation.gliding.flight()!.velocity);
  assert.ok(atTakingOff > 12 && flying > atTakingOff * 0.85, `${atTakingOff.toFixed(1)} m/s became ${flying.toFixed(1)}`);
  for (let t = 0; t < 120 && simulation.gliding.isFlying(); t += STEP) rider.go(STEP / 2);
  assert.ok(simulation.boarding.isRiding(), `it lands ${simulation.boarding.stage()}`);
  rider.go(1, { throttle: 1 });
  assert.ok(simulation.boarding.isRiding() && heightOf(rider) < 3);
});

test('the board is never in the ground, and the soles stand on its deck', () => {
  const rider = riderOn(FLAT);
  rider.go(0.5);
  rider.simulation.turnRide();
  rider.go(2, { throttle: 1 });
  rider.go(2, { throttle: 1 }, () => {
    const { at, turn } = rider.simulation.boarding.placed();
    assert.ok(length(at) - PLANET.radius > HOVER.clears && turn.every(Number.isFinite));
    const body = rider.simulation.body();
    const up = normalize(at);
    for (const ankle of [body.ankleL, body.ankleR]) {
      const above = dot(ankle, up) - dot(at, up);
      assert.ok(above > LIMB.ankleHeight - 0.03 && above < LIMB.ankleHeight + 0.07, `an ankle is ${above.toFixed(3)} m over the deck`);
    }
  });
});

test('every grab takes the real edge of the board, in both stances, and bends no joint too far', () => {
  const aloft: Omit<RideFeel, 'lead' | 'trick'> = { plank: UNDER_THE_FEET, pace: 0.6, lean: 0, sliding: 0, crouch: 0, aloft: 1, falling: 0, spinning: 0, braking: 0, pull: { left: 0, ahead: 0 }, pressed: 0, clearance: 3, wobble: 0, seconds: 0, tricking: 1, folds: 0, winds: 0, alsoGrabs: null, busy: { L: false, R: false } };
  for (const name of Object.keys(GRABS) as GrabName[]) {
    for (const lead of ['L', 'R'] as const) {
      const pose = ridingPose({ ...aloft, lead, trick: name });
      assert.ok(handMisses(pose, name, lead, UNDER_THE_FEET) < 0.05, `${name} misses by ${handMisses(pose, name, lead, UNDER_THE_FEET).toFixed(3)} m`);
      assert.ok(mostBent(pose) < 1);
      const nearest = Math.min(hoverboardBody.outside(pose.handL, 1), hoverboardBody.outside(pose.handR, 1));
      assert.ok(nearest > -0.012, `a hand is ${(-nearest).toFixed(3)} m inside the board`);
    }
  }
});

test('no key has two meanings', () => {
  const keysIn = (file: string, pattern: RegExp): string[] => [...readFileSync(file, 'utf8').matchAll(pattern)].map((match) => match[1]!);
  const pressed = keysIn('src/app/input.ts', /const [A-Z_]+_KEY = '(Key[A-Z])'/g);
  const taken = [...pressed, ...keysIn('src/app/menu-panel.ts', /\b(Key[A-Z]):/g)];
  assert.ok(pressed.length > 8);
  assert.equal(new Set(taken).size, taken.length, taken.join(' '));
});
