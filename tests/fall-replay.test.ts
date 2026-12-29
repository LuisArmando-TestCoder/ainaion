/** @central Watching a fall again: the tape holds it exactly, the film is the same each time, cuts to every move, slows for it and for the landing, and never looks from under the ground. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFallHint, FALL_PLAY, metresLeft } from '../src/app/fall-play.ts';
import { createFallReplay, REPLAY, seenFrom } from '../src/app/fall-replay.ts';
import { createFallTape, type FallMoment, type FallTape } from '../src/app/fall-tape.ts';
import { JOINTS, massCentre } from '../src/engine/body/index.ts';
import { distanceBetween, length, normalize } from '../src/engine/math/index.ts';
import type { Simulation } from '../src/engine/physics/index.ts';
import { droppedFrom, fallsFor, STEP } from './falling-body.ts';

function filmed(metres: number): { readonly tape: FallTape; readonly simulation: Simulation; readonly bodies: ReturnType<Simulation['body']>[] } {
  const simulation = droppedFrom(metres);
  const tape = createFallTape(STEP);
  const bodies: ReturnType<Simulation['body']>[] = [];
  const record = (): void => {
    const fall = simulation.falling.now();
    if (fall) bodies.push(simulation.body());
    tape.record({ walker: simulation.walker(), body: simulation.body(), hands: simulation.hands(), fall }, STEP);
  };
  fallsFor(simulation, 40, (seconds, now) => ({ performs: now?.performing === null && seconds % 4 < 0.05, bank: seconds % 8 < 4 ? 1 : 0 }), record);
  return { tape, simulation, bodies };
}

const { tape, bodies } = filmed(1000);

test('the tape gives back every step of the fall as it was', () => {
  assert.ok(tape.isReady());
  assert.ok(tape.steps() > bodies.length, 'the landing is on it too');
  assert.equal(tape.landsAt(), bodies.length);
  for (const step of [0, 200, bodies.length - 1]) for (const joint of JOINTS) assert.deepEqual(tape.at(step).body[joint], bodies[step]![joint]);
});

function watched(): { readonly moments: FallMoment[]; readonly paces: number[]; readonly eyes: ReturnType<ReturnType<typeof createFallReplay>['camera']>[] } {
  const replay = createFallReplay(tape, STEP);
  assert.ok(replay.begin());
  const [moments, paces, eyes]: [FallMoment[], number[], ReturnType<typeof replay.camera>[]] = [[], [], []];
  for (let moment = replay.step(STEP); moment; moment = replay.step(STEP)) {
    moments.push(moment);
    paces.push(replay.pace());
    eyes.push(replay.camera(() => 4600));
  }
  assert.ok(!replay.isPlaying());
  return { moments, paces, eyes };
}

test('the film runs to its end, is slow in the moves and quick between them, and is cut the same way each time', () => {
  const { moments, paces, eyes } = watched();
  assert.equal(moments.length, tape.steps() - 1);
  const inMoves = paces.filter((_, step) => moments[step]!.move > 0 && moments[step - 20]?.move === moments[step]!.move);
  assert.ok(inMoves.length > 60 && Math.max(...inMoves) < 1);
  assert.ok(Math.max(...paces) > 1.5 && Math.min(...paces) >= REPLAY.paces.lands - 1e-9);
  assert.deepEqual(watched().eyes.at(-1), eyes.at(-1));
  const cuts = eyes.filter((eye, step) => step > 0 && distanceBetween(eye.eye, eyes[step - 1]!.eye) > 2.5).length;
  assert.ok(cuts >= 4 && cuts < 40, `${cuts} cuts`);
});

test('the film always sees the body and never from under the ground', () => {
  const { moments, eyes } = watched();
  eyes.forEach(({ eye, target }, step) => {
    assert.ok(length(eye) >= 4600 + REPLAY.overGround - 1e-6);
    assert.ok(distanceBetween(target, massCentre(moments[step]!.body)) < 0.5);
  });
  const low = tape.at(tape.steps() - 1);
  for (const shot of REPLAY.shots) assert.ok(Math.abs(length(normalize(seenFrom(shot, low, 1, () => 4600).up)) - 1) < 1e-9);
});

test('a new fall takes the place of the old one', () => {
  const simulation = droppedFrom(300);
  const kept = createFallTape(STEP);
  const record = (): void => kept.record({ walker: simulation.walker(), body: simulation.body(), hands: simulation.hands(), fall: simulation.falling.now() }, STEP);
  fallsFor(simulation, 16, undefined, record);
  const first = kept.steps();
  assert.ok(kept.isReady());
  const rise = 100;
  simulation.carry({ point: ([x, y, z]) => [x, y + rise, z], direction: (way) => way });
  fallsFor(simulation, 4, undefined, record);
  assert.ok(kept.steps() < first && !kept.isReady());
});

test('the help follows the fall and does not stay', () => {
  const hint = createFallHint();
  const quiet = { isReady: false, isPlaying: false };
  const simulation = droppedFrom(1500);
  fallsFor(simulation, 2);
  assert.equal(hint.step(simulation.falling.now(), quiet, true, STEP), 'fall');
  fallsFor(simulation, 3);
  assert.equal(hint.step(simulation.falling.now(), quiet, true, STEP), 'move');
  assert.equal(hint.step(simulation.falling.now(), quiet, true, FALL_PLAY.shownFor.move), 'none');
  assert.equal(hint.step(null, { isReady: true, isPlaying: false }, true, STEP), 'again');
  assert.equal(hint.step(null, { isReady: true, isPlaying: true }, true, STEP), 'watch');
  assert.equal(hint.step(null, { isReady: true, isPlaying: false }, false, STEP), 'none');
  assert.deepEqual([6187, 640, 42].map(metresLeft), ['6 200 m', '640 m', '42 m']);
});
