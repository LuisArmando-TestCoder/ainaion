/** @central Holds O's rule that every ground of the universe answers a thrust with its own matter: each ground that wears layers throws something, by grain, weight, hold and damp, into two wings that lean with the rider, and all of it comes down again. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Quaternion } from '../src/engine/math/dual-quaternion.ts';
import { turnToBasis } from '../src/engine/math/quaternion.ts';
import { cross, dot, length, rotateAround, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { PLUME, type Puff } from '../src/engine/life/plumes.ts';
import { createThrown, liftedShare, settlingOf, type Sheet, sheetOf } from '../src/engine/physics/thrown.ts';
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
const sheetOver = (...of: Parameters<typeof strikesOver>): Sheet => sheetOf(strikesOver(...of).at(-1)!);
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
  assert.ok(sheetOver('sand').thick > 3 * sheetOver('rock').thick);
  const [dry, wet] = [thrownOver('earth, torn'), thrownOver('earth, torn', { damp: 0.9 })];
  assert.ok(covers(wet, 'dust') < 0.3 * covers(dry, 'dust'));
  assert.ok(covers(wet, 'piece') > covers(dry, 'piece'));
});

test('a heavier or larger grain falls faster, and needs more wind to fly', () => {
  assert.ok(settlingOf(0.00003, 2600, 9.8) < 0.1 && settlingOf(0.01, 2600, 9.8) > 8);
  assert.ok(settlingOf(0.001, 220, 9.8) < settlingOf(0.001, 2600, 9.8));
  assert.ok(liftedShare(0.0004, 2000, 0, 20, 9.8) > liftedShare(0.03, 2000, 0, 20, 9.8));
});

test('both wings rise with how hard the board hastens, and each is divided by the lean to its own side', () => {
  const { steady, most } = THRUST.wings;
  assert.deepEqual(wingsOf(0, 0), { left: steady, right: steady });
  const rising = [0, 2, 5, 10, 40].map((hastens) => wingsOf(hastens, 0).left);
  rising.slice(1).forEach((height, index) => assert.ok(height > rising[index]!));
  assert.ok(rising.at(-1)! <= most && rising.at(-1)! > 0.99 * most);
  assert.equal(wingsOf(5, 0.5).left, wingsOf(5, 0).left);
  assert.ok(Math.abs(wingsOf(5, 0.5).right * (1 + THRUST.wings.divides * 0.5) - wingsOf(5, 0).right) < 1e-9);
  assert.deepEqual(wingsOf(5, -0.4), { left: wingsOf(5, 0.4).right, right: wingsOf(5, 0.4).left });
});

test('leaning right lowers what flies on the right, and leaves the left as high as it was', () => {
  const RIGHT: Vec3 = [0, 0, 1];
  const highestOn = (side: 1 | -1, lean: number): number => highest(thrownOver('sand', { lean }).filter(({ kind, at }) => kind === 'piece' && side * dot(at, RIGHT) > 0));
  assert.ok(highestOn(1, 0.6) < 0.7 * highestOn(1, 0), `right ${highestOn(1, 0.6)}, upright ${highestOn(1, 0)}`);
  assert.ok(highestOn(-1, 0.6) > 0.9 * highestOn(-1, 0));
});

test('the slower the board, the less flies, and at rest nothing does', () => {
  const counts = [0, 7, 20].map((speed) => sheetOver('sand', { speed }).force);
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

test('wherever a ground sheds blades its wings are made of them, lower than those of sand, and bare ground throws no grass', () => {
  for (const name of NAMES) assert.equal(sheetOver(name).sward > 0.3, (GROUND_THROWN[name].sheds as readonly string[]).includes('blade'), name);
  const [meadow, sand] = [sheetOver('grass'), sheetOver('sand')];
  assert.ok(meadow.sward > 0.95 && meadow.force < 0.85 * sand.force);
  assert.ok(meadow.colour[1] > meadow.colour[0] && meadow.colour[1] > 2 * meadow.colour[2]);
});
