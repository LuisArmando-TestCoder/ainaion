/** @central Holds O's rule that every ground of the universe answers a thrust with its own matter: each ground that wears layers throws something, by grain, weight, hold and damp, into two wings that lean with the rider, and all of it comes down again. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Quaternion } from '../src/engine/math/dual-quaternion.ts';
import { turnToBasis } from '../src/engine/math/quaternion.ts';
import { cross, dot, length, rotateAround, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { PLUME, type Puff } from '../src/engine/life/plumes.ts';
import { createThrown, liftedShare, settlingOf } from '../src/engine/physics/thrown.ts';
import { BOARD_NOZZLE, createThrust, type Strike, THRUST, wingsOf } from '../src/engine/physics/thrust.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { GROUNDS } from '../src/engine/gpu/shaders/grounds.ts';
import { GROUND_THROWN } from '../src/engine/world/ground-thrown.ts';
import type { GroundName, MatterShares } from '../src/engine/world/grounds.ts';

const RADIUS = 400;
const STEP = 1 / 60;
const END = 4;
const LAND: Ground = { under: () => ({ radius: RADIUS }), mixAt: () => ({ sand: 1 }) };
const NAMES = Object.keys(GROUND_THROWN) as GroundName[];
const DRY = { damp: 0, cold: 0, aged: 0, rich: 0, steep: 0, shaded: 0 };

function leaning(up: Vec3, nose: Vec3, lean: number): Quaternion {
  const top = rotateAround(up, nose, lean);
  return turnToBasis(cross(top, nose), top, nose);
}

function strikesOver(ground: GroundName, { speed = 20, lean = 0, damp = 0 } = {}): readonly Strike[] {
  const thrust = createThrust(() => ({ matter: { [ground]: 1 } as MatterShares, place: { ...DRY, damp } }));
  for (let now = 0; now <= END; now += STEP) {
    const angle = (now * speed) / RADIUS;
    const up: Vec3 = [Math.sin(angle), Math.cos(angle), 0];
    const pose = { at: scale(up, RADIUS + 0.5), turn: leaning(up, [up[1], -up[0], 0], lean) };
    thrust.step({ source: 'board', pose, nozzle: BOARD_NOZZLE, thrust: 1, steer: 0, fastest: 20 }, LAND, now, STEP);
  }
  return thrust.strikes(END);
}
const thrownOver = (...of: Parameters<typeof strikesOver>): readonly Puff[] => createThrown()(strikesOver(...of), END);
const covers = (puffs: readonly Puff[], kind: Puff['kind']): number => puffs.filter((puff) => puff.kind === kind).reduce((sum, { strength, wide }) => sum + strength * wide * wide, 0);
const highest = (puffs: readonly Puff[]): number => Math.max(...puffs.map(({ at }) => length(at) - RADIUS));

test('every ground that wears layers has an answer, and gives matter of its own under full thrust', () => {
  assert.deepEqual([...NAMES].sort(), Object.keys(GROUNDS).sort());
  for (const name of NAMES) {
    const puffs = thrownOver(name);
    assert.ok(puffs.length > 10, `${name} throws next to nothing: give it a line in GROUND_THROWN that answers`);
    assert.ok(puffs.length < PLUME.most / 2, `${name} throws ${puffs.length} puffs, more than half of all there may be`);
  }
});

test('loose ground gives more than firm ground, and damp turns dust into clods', () => {
  assert.ok(covers(thrownOver('sand'), 'grains') > 3 * covers(thrownOver('rock'), 'grains'));
  const [dry, wet] = [thrownOver('earth, torn'), thrownOver('earth, torn', { damp: 0.9 })];
  assert.ok(covers(wet, 'dust') < 0.3 * covers(dry, 'dust'));
  assert.ok(covers(wet, 'piece') > covers(dry, 'piece'));
});

test('a heavier or larger grain falls faster, and needs more wind to fly', () => {
  assert.ok(settlingOf(0.00003, 2600, 9.8) < 0.1 && settlingOf(0.01, 2600, 9.8) > 8);
  assert.ok(settlingOf(0.001, 220, 9.8) < settlingOf(0.001, 2600, 9.8));
  assert.ok(liftedShare(0.0004, 2000, 0, 20, 9.8) > liftedShare(0.03, 2000, 0, 20, 9.8));
});

test('both wings stand level while the rider is upright, and bend smoothly from there', () => {
  assert.deepEqual(wingsOf(0, 0), { left: 1, right: 1 });
  const near = wingsOf(1e-4, 0);
  assert.ok(Math.abs(near.left - 1) < 1e-3 && Math.abs(near.right - 1) < 1e-3);
  const leans = [0.1, 0.3, 0.5, 0.7, 0.9];
  leans.slice(1).forEach((lean, index) => {
    const [less, more] = [wingsOf(leans[index]!, 0), wingsOf(lean, 0)];
    assert.ok(more.left > less.left && more.right < less.right);
  });
  const steps = [0, 0.3, 0.6, 0.9].map((lean) => wingsOf(lean, 0));
  assert.ok(Math.abs(steps[1]!.left / steps[0]!.left - steps[3]!.left / steps[2]!.left) < 1e-9, 'the tall wing does not rise by an exponential');
  assert.ok(steps[0]!.right - steps[1]!.right > 2 * (steps[2]!.right - steps[3]!.right), 'the low wing does not fall by a logarithm');
  assert.deepEqual(wingsOf(-0.4, 0), { left: wingsOf(0.4, 0).right, right: wingsOf(0.4, 0).left });
  assert.equal(wingsOf(9, 9).left, THRUST.wings.highest);
});

test('leaning right throws the ground high on the left and low on the right', () => {
  const RIGHT: Vec3 = [0, 0, 1];
  const puffs = thrownOver('sand', { lean: 0.7 }).filter(({ kind }) => kind === 'grains');
  const left = highest(puffs.filter(({ at }) => dot(at, RIGHT) < 0));
  const right = highest(puffs.filter(({ at }) => dot(at, RIGHT) > 0));
  assert.ok(left > 2 * right, `left ${left.toFixed(2)} m, right ${right.toFixed(2)} m`);
});

test('the slower the board, the less flies, and at rest nothing does', () => {
  const counts = [0, 7, 20].map((speed) => covers(thrownOver('sand', { speed }), 'grains'));
  assert.equal(counts[0], 0);
  assert.ok(counts[1]! < counts[2]!);
});

test('whatever is heavy comes down on the ground it came from, and everything is gone in the end', () => {
  const strikes = strikesOver('gravel');
  const shown = createThrown();
  const pieces = [0, 0.5, 1].flatMap((later) => shown(strikes, END + later)).filter(({ kind }) => kind === 'piece');
  assert.ok(pieces.length > 0 && pieces.every(({ at }) => length(at) > RADIUS - 0.35));
  assert.deepEqual(shown(strikes, END + 6), []);
});
