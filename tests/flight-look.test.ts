/** @central Holds the look of a flight to its rules: streaks come with speed and never on foot, vapour with load and wet air and never on the ground, a planet that names no film is shot on the plain one, the film changes over within moments and never overshoots, and the first planet asks for none of it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { condensed, FILM_CHANGE, filmOf, goneOver, PLAIN_FILM, speedStreaks, wetness } from '../src/engine/techniques/index.ts';
import { type FlightState, type FlyerAsk, launched, readingOf, stepFlight } from '../src/engine/physics/glider-flight.ts';
import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import { VOLUNA_CLOUDS, VOLUNA_FILM } from '../src/engine/world/planets/voluna.ts';

const FRAME = 1 / 60;
const cloudsFrom = VOLUNA_CLOUDS.bottom;

test('streaks come with speed, never on foot, and a slow machine never smears more than its shutter', () => {
  for (const pace of [0, 1.4, 4.6, 9]) assert.equal(speedStreaks(pace, FRAME), 0);
  assert.ok(speedStreaks(18, FRAME) > 0 && speedStreaks(30, FRAME) > speedStreaks(18, FRAME));
  assert.ok(speedStreaks(30, 1 / 15) < speedStreaks(30, FRAME));
  assert.equal(speedStreaks(30, 0), 0);
});

test('vapour shows in level flight only near the clouds, in a hard turn anywhere, and never at a walk', () => {
  assert.equal(condensed(1, 16, wetness(20, cloudsFrom)), 0);
  assert.ok(condensed(1, 16, wetness(cloudsFrom, cloudsFrom)) > 0.3);
  assert.ok(condensed(1.8, 16, wetness(20, cloudsFrom)) > 0.05);
  assert.equal(condensed(1.8, 4, wetness(cloudsFrom, cloudsFrom)), 0);
  assert.equal(condensed(-0.4, 16, wetness(cloudsFrom, cloudsFrom)), 0);
});

test('on the real wing a level glide low down is clear, one near the clouds trails white, and pulling out of a dive shows white even low', () => {
  const air = { wind: [0, 0, 0], feetAbove: 400, prone: 1, spread: 1 } as const;
  const flown = (from: FlightState, ask: FlyerAsk, seconds: number): FlightState =>
    Array.from({ length: Math.round(seconds / FRAME) }).reduce<FlightState>((state) => stepFlight(state, ask, air, FRAME), from);
  const whiteAt = (state: FlightState, metresUp: number): number => {
    const { load, airspeed } = readingOf(state, air.wind);
    return condensed(load, airspeed, wetness(metresUp, cloudsFrom));
  };
  const level = flown(launched([0, 0, 7000], [0, 8, 0], [0, 1, -0.05]), { bank: 0, pitch: 0 }, 20);
  const pulling = flown(flown(level, { bank: 0, pitch: 1 }, 3), { bank: 0, pitch: -1 }, 0.5);
  assert.equal(whiteAt(level, 20), 0);
  assert.ok(whiteAt(level, cloudsFrom) > 0.7);
  assert.ok(whiteAt(pulling, 20) > 0.5);
});

test('a film goes over to the next within moments, never past it, and stays exactly as it is when nothing changes', () => {
  const voluna = filmOf(VOLUNA_FILM);
  assert.deepEqual(goneOver(PLAIN_FILM, PLAIN_FILM, FRAME), PLAIN_FILM);
  const soon = goneOver(PLAIN_FILM, voluna, FRAME);
  assert.ok(soon.saturation > PLAIN_FILM.saturation && soon.saturation < voluna.saturation);
  assert.ok(Math.abs(goneOver(PLAIN_FILM, voluna, 5 / FILM_CHANGE.rate).saturation - voluna.saturation) < 0.001);
});

test('the first planet asks for none of it', () => {
  const { film, speedBlur, wingVapour, materials, goldenMist, chalet } = FIRST_PLANET;
  assert.deepEqual([film, speedBlur, wingVapour, materials, goldenMist, chalet], Array(6).fill(undefined));
  assert.deepEqual(filmOf(film), PLAIN_FILM);
});
