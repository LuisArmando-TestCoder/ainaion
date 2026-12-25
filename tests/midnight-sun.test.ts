/** @central The mountain of the great temple lies in endless sunlight: at every moment of a full turn of the planet the sun stands over its horizon, no land rises before it, and neither Saturn nor the rings come between. The first home keeps its days and its nights. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, dot, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { biomeOnGround, buildPlanet, DAY_SECONDS, FIRST_HOME, MOUNT, mountOf, ORBIT_METRES, PLANET, ringAround, SATURN, SKY_FRAME, sunDirection, sunOver, surfaceRadius, TO_SATURN, WORLD_SEED } from '../src/engine/world/index.ts';

const MOMENTS = Array.from({ length: DAY_SECONDS / 10 }, (_, step) => step * 10);
const EYE_METRES = 1.6;
const LOOKS_METRES = 640;
const { up } = mountOf(WORLD_SEED)!;
const planet = buildPlanet(WORLD_SEED);
const eyes: readonly Vec3[] = [up, ...ringAround(up, MOUNT.summit - 8, 6)].map((place) => scale(place, surfaceRadius(planet, place) + EYE_METRES));

const isLandBetween = (eye: Vec3, sun: Vec3): boolean =>
  Array.from({ length: LOOKS_METRES / 4 }, (_, step) => add(eye, scale(sun, (step + 1) * 4))).some((point) => Math.sqrt(dot(point, point)) < surfaceRadius(planet, normalize(point)));

const inSaturn = (direction: Vec3): Vec3 => add(direction, scale(SKY_FRAME.axis, dot(direction, SKY_FRAME.axis) * (1 / SATURN.poleShare - 1)));

function isSaturnBetween(eye: Vec3, sun: Vec3): boolean {
  const from = inSaturn(add(eye, scale(TO_SATURN, -ORBIT_METRES)));
  const toward = inSaturn(sun);
  const along = -dot(from, toward) / dot(toward, toward);
  const nearest = add(from, scale(toward, along));
  return along > 0 && dot(nearest, nearest) < (SATURN.equatorKilometres * SATURN.metresPerKilometre) ** 2;
}

const areRingsBetween = (eye: Vec3, sun: Vec3): boolean => dot(eye, SKY_FRAME.axis) * dot(sun, SKY_FRAME.axis) < 0;

test('on every world that has the great mountain, the sun never sets over it', () => {
  for (const seed of [WORLD_SEED, 2, 3, 4, 6, 10, 12]) {
    const mount = mountOf(seed);
    assert.ok(mount, `world ${seed} has no mountain`);
    const lowest = Math.min(...MOMENTS.map((seconds) => dot(sunDirection(seconds), mount.up)));
    assert.ok(lowest > MOUNT.lowestSun - 1e-6, `world ${seed}: the sun sinks to ${lowest}`);
  }
});

test('from all over the summit the sun is in sight all day: no land, no Saturn and no rings stand before it', () => {
  assert.ok(isLandBetween(eyes[0]!, scale(up, -1)), 'the land must be able to hide the sun');
  assert.ok(isSaturnBetween(eyes[0]!, TO_SATURN), 'Saturn must be able to hide the sun');
  assert.ok(areRingsBetween(eyes[0]!, scale(SKY_FRAME.axis, -1)), 'the rings must be able to hide the sun');
  for (const seconds of MOMENTS) {
    const sun = sunDirection(seconds);
    for (const eye of eyes) {
      assert.ok(!isLandBetween(eye, sun), `land hides the sun at ${seconds}`);
      assert.ok(!isSaturnBetween(eye, sun), `Saturn hides the sun at ${seconds}`);
      assert.ok(!areRingsBetween(eye, sun), `the rings hide the sun at ${seconds}`);
    }
  }
});

test('Saturn stands half risen over the summit, and the sun goes all the way round', () => {
  const saturn = Math.asin(dot(TO_SATURN, up));
  const reach = Math.asin((SATURN.equatorKilometres * SATURN.poleShare) / SATURN.orbitKilometres);
  assert.ok(saturn + reach > 0.3 && saturn - reach < 0, `Saturn at ${saturn}`);
  const [ahead, , aside] = ringAround(up, PLANET.radius * Math.PI / 2, 8);
  const quarters = new Set(MOMENTS.map((seconds) => Math.floor((Math.atan2(dot(sunDirection(seconds), aside!), dot(sunDirection(seconds), ahead!)) + Math.PI) / (Math.PI / 4))));
  assert.ok(quarters.size >= 8);
});

test('the sun climbs towards noon and sinks towards midnight as the shares of dawn and dusk say, on the mountain too', () => {
  for (const place of [up, FIRST_HOME]) {
    for (const seconds of MOMENTS) {
      const { rising } = sunOver(sunDirection(seconds), place);
      const climbs = dot(sunDirection(seconds + 1), place) - dot(sunDirection(seconds - 1), place);
      assert.ok(Math.abs(climbs / 2 - (rising * 2 * Math.PI) / DAY_SECONDS) < 1e-6);
    }
  }
});

test('the first home keeps bright noons and dark nights', () => {
  const heights = MOMENTS.map((seconds) => dot(sunDirection(seconds), FIRST_HOME));
  assert.ok(Math.max(...heights) > 0.9);
  assert.ok(Math.min(...heights) < -0.4);
});

test('the mountain stands in a summer meadow, and past it the pole keeps its snow', () => {
  const snowAt = (place: Vec3): number => biomeOnGround(planet, place).snow;
  for (const metres of [0, 60, 120, 165]) assert.ok(ringAround(up, metres, 24).every((place) => snowAt(place) === 0), `snow at ${metres} m`);
  assert.ok(ringAround([0, 1, 0], 20, 24).filter((place) => snowAt(place) > 0.5).length > 12);
});
