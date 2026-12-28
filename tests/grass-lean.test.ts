/** @central From wherever the meadow is seen, the blades may not all point at the eye, since that opens the ground between the blades. These tests turn the eye all round a combed blade, from the horizon to straight above, and hold how much of its length still shows. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cross, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { leanSeen } from '../src/engine/world/grass-lean.ts';

const UP: Vec3 = [0, 1, 0];
const COMBS = [0.75, 0.95, 1.15, 1.8];
const AROUND = Array.from({ length: 24 }, (_, index) => (index / 24) * 2 * Math.PI);
const STEEP = Array.from({ length: 18 }, (_, index) => ((index * 5 + 2) * Math.PI) / 180);
const WAVES = [0, 0.5, 1];
const OWNS = Array.from({ length: 16 }, (_, index) => (index + 0.5) / 16);
const LEAST_SHOWN = 0.42;
const OWN = 0.7;

const eyeAt = (turn: number, steep: number): Vec3 => [Math.cos(steep) * Math.cos(turn), Math.sin(steep), Math.cos(steep) * Math.sin(turn)];
const blade = (bend: Vec3): Vec3 => normalize([bend[0], 1, bend[2]]);
const shownOf = (axis: Vec3, eye: Vec3): number => length(cross(axis, eye));

const everyView = COMBS.flatMap((comb) => WAVES.flatMap((wave) => AROUND.flatMap((turn) => STEEP.map((steep) => ({ bend: [comb, 0, 0] as Vec3, wave, eye: eyeAt(turn, steep), turn, steep })))));

test('from every side and every height the blades of a spot show much of their length between them', () => {
  const least = everyView.map((view) => ({ ...view, shown: OWNS.reduce((sum, own) => sum + shownOf(blade(leanSeen(view.bend, view.eye, UP, view.wave, own)), view.eye), 0) / OWNS.length })).reduce((one, other) => (other.shown < one.shown ? other : one));
  assert.ok(least.shown >= LEAST_SHOWN, JSON.stringify(least));
});

test('without this rule some views would look straight down the blades', () => {
  assert.ok(Math.min(...everyView.map(({ bend, eye }) => shownOf(blade(bend), eye))) < 0.1);
});

test('looking the way the grass is combed, or straight down, it keeps its silk', () => {
  for (const comb of COMBS) for (const wave of WAVES) {
    assert.ok(dot(leanSeen([comb, 0, 0], eyeAt(Math.PI, 0.3), UP, wave, OWN), [1, 0, 0]) >= comb);
    assert.ok(length(sub(leanSeen([comb, 0, 0], UP, UP, wave, OWN), [comb, 0, 0])) < 1e-9);
  }
});

test('against the comb and from the side it stands straighter, and a gust presses it back', () => {
  const against = eyeAt(0, 0.2);
  const lean = (eye: Vec3, wave: number): number => dot(leanSeen([1, 0, 0], eye, UP, wave, OWN), [1, 0, 0]);
  assert.ok(Math.abs(lean(against, 0.5)) < 0.5);
  assert.ok(lean(eyeAt(Math.PI / 2, 0.2), 0.5) < 0.6);
  assert.ok(lean(against, 1) > lean(against, 0));
});

test('nothing jumps while the eye moves, not even over the top', () => {
  const STEP = 0.01;
  for (const { bend, wave, turn, steep } of everyView) {
    const here = leanSeen(bend, eyeAt(turn, steep), UP, wave, OWN);
    for (const next of [eyeAt(turn + STEP, steep), eyeAt(turn, steep + STEP)]) assert.ok(length(sub(leanSeen(bend, next, UP, wave, OWN), here)) < 0.08 * Math.max(1, bend[0]));
  }
  const overTop = [0.01, -0.01].map((aside) => leanSeen([1, 0, 0], normalize([aside, 1, 0]), UP, 0, OWN));
  assert.ok(length(sub(overTop[0]!, scale(overTop[1]!, 1))) < 0.05);
});
