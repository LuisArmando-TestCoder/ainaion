/** @central The night of every planet: it comes without a jump and is left behind on the way to space, what falls on the land is fainter than the sky it comes from and far below the light of day, faint light turns cool, lamplight stays warm, and every planet has a night. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, dot, scale, type Vec3 } from '../src/engine/math/index.ts';
import { DAY_SECONDS, FIRST_HOME, FIRST_NIGHT, FIRST_PLANET, PLANET, blueHourAt, hueKept, NIGHT_LIGHT, nightFall, nightShare, nightStrength, SKY_FRAME, sunDirection, VOLUNA_NIGHT, VOLUNA_SHAPE } from '../src/engine/world/index.ts';

const UP: Vec3 = SKY_FRAME.home;
const NIGHTS = { FIRST_NIGHT, VOLUNA_NIGHT };
const sunAt = (height: number): Vec3 => add(scale(SKY_FRAME.west, Math.sqrt(1 - height * height)), scale(UP, height));
const strengthAt = (height: number, metres = 2): number => nightStrength(VOLUNA_NIGHT, UP, sunAt(height), { metresUp: metres, radius: VOLUNA_SHAPE.radius });
const weighed = (colour: readonly number[]): number => dot(colour as unknown as Vec3, NIGHT_LIGHT.rods);

test('night comes without a jump, and never while the sun is up', () => {
  assert.equal(strengthAt(0), 0);
  assert.equal(strengthAt(-0.3), 1);
  for (let height = 0.2; height > -0.5; height -= 0.002) assert.ok(strengthAt(height - 0.002) - strengthAt(height) < 0.03, `a jump at ${height}`);
  assert.equal(strengthAt(-0.5, VOLUNA_NIGHT.leavesAloft[1]), 0);
});

test('night waits on a mountain, where the sun is seen for longer, and is whole there before midnight', () => {
  assert.equal(strengthAt(-0.2, 150), 0);
  assert.ok(strengthAt(-0.2) > 0.5);
  assert.equal(strengthAt(-0.5, 150), 1);
});

test('midnight is whole in the home meadow of the first planet, where the sun never sinks deep, and comes there without a jump', () => {
  const metresUp = 10;
  const stands = { metresUp, radius: PLANET.radius };
  const nights = Array.from({ length: DAY_SECONDS }, (_, second) => sunDirection(second)).map((sun) => ({ sun, strength: nightStrength(FIRST_NIGHT, FIRST_HOME, sun, stands), blue: blueHourAt(FIRST_NIGHT, FIRST_HOME, sun, stands) }));
  const darkest = nights.reduce((least, each) => (dot(each.sun, FIRST_HOME) < dot(least.sun, FIRST_HOME) ? each : least));
  assert.ok(darkest.strength > 0.95 && darkest.blue < 0.05);
  assert.ok(nights.every(({ strength }, second) => Math.abs(strength - nights.at(second - 1)!.strength) < 0.03));
  assert.ok(nights.every(({ sun, strength }) => dot(sun, FIRST_HOME) < 0 || strength === 0));
});

test('the blue hour lies between sunset and night, and is over at midnight', () => {
  const blueAt = (height: number): number => blueHourAt(VOLUNA_NIGHT, UP, sunAt(height), { metresUp: 2, radius: VOLUNA_SHAPE.radius });
  assert.equal(blueAt(0), 0);
  assert.ok(blueAt(-0.17) > 0.9);
  assert.equal(blueAt(-0.34), 0);
});

test('faint light turns cool and lamplight on turf stays warm', () => {
  const [red, green, blue] = NIGHT_LIGHT.silver;
  assert.ok(red < green && green < blue);
  assert.ok(hueKept([0.001, 0.002, 0.003]) < 0.05, 'grass under the night sky has little hue');
  assert.ok(hueKept([0.018, 0.016, 0.002]) > 0.8, 'turf five metres from a lantern keeps its own');
});

for (const [name, night] of Object.entries(NIGHTS)) {
  test(`${name}: the sky is navy, lighter toward the horizon and never black`, () => {
    const [red, green, blue] = night.zenith;
    assert.ok(red > 0 && red < green && green < blue);
    assert.ok(weighed(night.horizon) > 3 * weighed(night.zenith));
  });

  test(`${name}: land gets only what its sky gives, a hundredth of the light of day`, () => {
    assert.ok(weighed(nightFall(night)) < weighed(night.horizon) && weighed(nightFall(night)) > weighed(night.zenith));
    assert.ok(nightShare(night) < 0.02);
  });
}

test('the first planet has the night that is checked here', () => {
  assert.equal(FIRST_PLANET.night, FIRST_NIGHT);
});
