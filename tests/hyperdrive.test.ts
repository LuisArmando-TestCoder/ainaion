/** @central What the pilot sees in hyperdrive follows the physics of near light speed, comes and goes without a jump, and lets the pilot look back without turning the ship. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bentTo } from '../src/app/flight-marks.ts';
import { AHEAD, glanced, turnedView } from '../src/app/glance.ts';
import { distanceBetween, dot, length, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { SPACEFLIGHT } from '../src/engine/physics/spaceflight.ts';
import { AT_REST, HYPERDRIVE, isRushing, type Rush, rushBetween, rushOn } from '../src/engine/world/hyperdrive.ts';
import { dopplerAt, restOf, seenFrom, shiftedLight, shownLight } from '../src/engine/world/relativity.ts';

const TOWARD: Vec3 = [0, 0, 1];
const way = (degrees: number): Vec3 => [Math.sin((degrees * Math.PI) / 180), 0, Math.cos((degrees * Math.PI) / 180)];
const degreesOff = (direction: Vec3): number => (Math.acos(Math.min(1, dot(direction, TOWARD))) * 180) / Math.PI;
const level = (light: Vec3): number => dot(light, [0.2126, 0.7152, 0.0722]);
const STEP = 1 / 60;

test('at rest nothing is bent, shifted or dimmed', () => {
  for (const degrees of [0, 40, 90, 180]) {
    assert.ok(distanceBetween(restOf(way(degrees), TOWARD, 0), way(degrees)) < 1e-9);
    shownLight(dopplerAt(way(degrees), TOWARD, 0)).forEach((channel) => assert.ok(Math.abs(channel - 1) < 1e-9));
  }
});

test('the sky crowds together ahead, by the known angle, and the way back undoes it', () => {
  assert.ok(Math.abs(degreesOff(seenFrom(way(90), TOWARD, 0.8)) - (Math.acos(0.8) * 180) / Math.PI) < 1e-6);
  for (const degrees of [3, 60, 120, 177]) {
    const seen = seenFrom(way(degrees), TOWARD, 0.7);
    assert.ok(degreesOff(seen) < degrees);
    assert.ok(distanceBetween(restOf(seen, TOWARD, 0.7), way(degrees)) < 1e-9);
  }
});

test('waves arrive faster ahead and slower behind by the same factor, and slower square to the way', () => {
  assert.ok(Math.abs(dopplerAt(way(0), TOWARD, 0.8) - 3) < 1e-9);
  assert.ok(Math.abs(dopplerAt(way(180), TOWARD, 0.8) - 1 / 3) < 1e-9);
  assert.ok(Math.abs(dopplerAt(way(90), TOWARD, 0.8) - 0.6) < 1e-9);
});

test('light grows brighter and bluer ahead, and redder and dimmer the further one looks back', () => {
  let before = Infinity;
  let redBefore = 0;
  for (let degrees = 0; degrees <= 180; degrees += 5) {
    const doppler = dopplerAt(way(degrees), TOWARD, HYPERDRIVE.lightShare);
    for (const light of [shiftedLight(doppler), shownLight(doppler)]) assert.ok(light.every((channel) => Number.isFinite(channel) && channel > 0));
    const light = shownLight(doppler);
    assert.ok(level(light) < before && light[0] / light[2] > redBefore, `${degrees} degrees`);
    [before, redBefore] = [level(light), light[0] / light[2]];
  }
  assert.ok(level(shownLight(3)) > 3 && level(shownLight(1 / 3)) < 0.2);
});

test('the bend follows the speed of the ship: none in plain flight, rising without a jump', () => {
  assert.equal(rushOn(AT_REST, [0, 0, SPACEFLIGHT.speed.spaceBoost], 0, STEP), AT_REST);
  let rush: Rush = AT_REST;
  for (let speed = SPACEFLIGHT.speed.spaceBoost; speed < SPACEFLIGHT.leap.metresPerSecond; speed += 60) {
    const next = rushOn(rush, [0, 0, speed], 1, STEP);
    assert.ok(next.beta >= rush.beta && next.beta - rush.beta < 0.03 && next.beta < 1);
    assert.ok(next.travelled > rush.travelled);
    rush = next;
  }
  assert.equal(rush.beta, HYPERDRIVE.lightShare);
  assert.ok(isRushing(rush) && !isRushing(AT_REST));
});

test('a turning ship never spins the sky around its path', () => {
  let rush: Rush = AT_REST;
  for (let step = 0; step < 1200; step++) {
    const angle = step * 0.01;
    const next = rushOn(rush, [9000 * Math.sin(angle), 9000 * Math.cos(angle), 0], 1, STEP);
    assert.ok(Math.abs(dot(next.over, next.toward)) < 1e-9 && Math.abs(length(next.over) - 1) < 1e-9);
    if (step > 0) assert.ok(distanceBetween(next.over, rush.over) < 0.02);
    const between = rushBetween(rush, next, 0.5);
    assert.ok(Math.abs(length(between.toward) - 1) < 1e-9);
    rush = next;
  }
});

test('the mark for home moves with the bent picture and keeps its distance', () => {
  const rush: Rush = { ...AT_REST, beta: 0.8 };
  const bent = bentTo([100, 0, 0], [0, 0, 0], rush);
  assert.ok(Math.abs(length(bent) - 100) < 1e-9 && Math.abs(degreesOff(normalize(bent)) - 36.87) < 0.01);
  assert.deepEqual(bentTo([100, 0, 0], [0, 0, 0], AT_REST), [100, 0, 0]);
});

test('a held key looks back past the ship, letting go looks ahead again, and the distance stays', () => {
  const still = { dragged: [0, 0], isDragging: false, back: false } as const;
  const view = { eye: [0, 6, -25] as Vec3, target: [0, 0, 34] as Vec3, up: [0, 1, 0] as Vec3, fieldOfView: 1 };
  let glance = AHEAD;
  for (let step = 0; step < 120; step++) glance = glanced(glance, { ...still, back: true }, false, true, STEP);
  const back = turnedView(view, [0, 0, 0], [0, 1, 0], glance);
  assert.ok(back.eye[2] > 24.9 && back.target[2] < -33 && Math.abs(length(back.eye) - length(view.eye)) < 1e-6);
  for (let step = 0; step < 300; step++) glance = glanced(glance, still, false, true, STEP);
  assert.equal(glance, AHEAD);
  assert.equal(turnedView(view, [0, 0, 0], [0, 1, 0], glance), view);
  assert.equal(glanced(AHEAD, { ...still, dragged: [1, 0], isDragging: true }, false, true, STEP), AHEAD);
  assert.ok(glanced(AHEAD, { ...still, dragged: [1, 0], isDragging: true }, true, true, STEP).around < 0);
});
