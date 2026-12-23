/** @central The planet is a moon in a real gap of Saturn's rings: the rings follow the measured table, turn by Kepler's law and scatter no more light than they get, the sun never goes behind Saturn, and the black hole bends light as Schwarzschild's metric says. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, length, type Vec3 } from '../src/engine/math/vec3.ts';
import { bentRay, BLACK_HOLE, CRITICAL_IMPACT, DISK_NORMAL, TO_BLACK_HOLE } from '../src/engine/world/black-hole.ts';
import { driftSpeed, ORBIT_METRES, RING_AHEAD, RING_BANDS, ringLight, ringOpticalDepth, SATURN, TO_SATURN } from '../src/engine/world/saturn.ts';
import { DAY_SECONDS, FIRST_HOME, MOON, SKY_FRAME, sunDirection } from '../src/engine/world/sky.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const degrees = (radians: number): number => (radians * 180) / Math.PI;
const elevation = (direction: Vec3): number => degrees(Math.asin(dot(direction, FIRST_HOME)));

test('Saturn, the rings and the days share one upright frame', () => {
  for (const direction of [SKY_FRAME.axis, SKY_FRAME.home, SKY_FRAME.west, TO_SATURN, RING_AHEAD, TO_BLACK_HOLE, DISK_NORMAL]) assert.ok(Math.abs(length(direction) - 1) < 1e-9);
  assert.ok(Math.abs(dot(TO_SATURN, SKY_FRAME.axis)) < 1e-9, 'Saturn lies in the plane of the rings');
  assert.ok(Math.abs(dot(RING_AHEAD, TO_SATURN)) < 1e-9);
});

test('from home both Saturn and the black hole stand above the horizon', () => {
  assert.ok(elevation(TO_SATURN) > 20 && elevation(TO_SATURN) < 45, `Saturn at ${elevation(TO_SATURN)}`);
  assert.ok(elevation(TO_BLACK_HOLE) > 20 && elevation(TO_BLACK_HOLE) < 50, `black hole at ${elevation(TO_BLACK_HOLE)}`);
});

test('the sun never goes behind Saturn, so no hour of the day turns dark', () => {
  const pole = Math.asin((SATURN.equatorKilometres * SATURN.poleShare) / SATURN.orbitKilometres);
  for (let seconds = 0; seconds < DAY_SECONDS; seconds += 2) assert.ok(Math.asin(dot(sunDirection(seconds), SKY_FRAME.axis)) > pole + 0.02);
});

test('the planet and its moon ride inside the gap, and the gap lies inside the A ring', () => {
  const half = SATURN.gapHalfKilometres * SATURN.metresPerKilometre;
  assert.ok(half - SATURN.wakeMetres > PLANET.radius * 1.5);
  assert.ok(half > MOON.orbitRadius);
  assert.ok(ringOpticalDepth(SATURN.orbitKilometres - 500, 10) > 0.5);
  assert.ok(ringOpticalDepth(SATURN.orbitKilometres + 500, 10) > 0.5);
});

test('the B ring is thick, the Cassini Division nearly clear, and nothing lies outside the table', () => {
  assert.ok(ringOpticalDepth(107000, 10) > 2);
  assert.ok(ringOpticalDepth(120000, 10) < 0.2);
  assert.equal(ringOpticalDepth(60000, 10), 0);
  assert.ok(RING_BANDS.every(([inner, outer], index) => inner < outer && (index === 0 || inner >= RING_BANDS[index - 1]![1])));
});

test('rings nearer Saturn run ahead and rings farther out fall behind, by three halves of the offset', () => {
  const turning = (2 * Math.PI) / DAY_SECONDS;
  for (const offset of [-4000, -900, 900, 4000]) {
    const sheared = -1.5 * turning * offset;
    assert.ok(Math.abs(driftSpeed(offset) - sheared) < Math.abs(sheared) * 0.02);
  }
  assert.ok(Math.abs(driftSpeed(0)) < 1e-9);
  assert.ok(ORBIT_METRES > 100 * PLANET.radius);
});

test('a ring layer never sends out more light than falls on it, on either side', () => {
  for (const depth of [0.01, 0.1, 0.6, 2, 5]) {
    for (const eye of [0.01, 0.1, 0.4499, 0.45, 0.4501, 0.9]) {
      for (const sameSide of [true, false]) {
        const light = ringLight(depth, 0.45, eye, sameSide);
        assert.ok(light >= 0 && light <= 1, `${light} at ${depth}, ${eye}, ${sameSide}`);
      }
    }
  }
  assert.ok(ringLight(5, 0.45, 0.3, false) < 0.01, 'a thick ring is dark from its unlit side');
});

const past = (impact: number) => bentRay([-300, impact, 0], [1, 0, 0], 300);

test('light closer than 2.598 horizon radii falls in, and light farther out escapes', () => {
  assert.ok(Math.abs(CRITICAL_IMPACT - 2.598) < 1e-3);
  const start = (impact: number) => bentRay([-BLACK_HOLE.reach, impact, 0], [1, 0, 0]);
  assert.ok(start(CRITICAL_IMPACT - 0.12).captured);
  assert.ok(!start(CRITICAL_IMPACT + 0.12).captured);
});

test('far from the hole light bends by two horizon radii over its distance, as Einstein found', () => {
  for (const impact of [30, 60]) {
    const { direction } = past(impact);
    const bend = Math.atan2(-direction[1], direction[0]);
    assert.ok(Math.abs(bend / (2 / impact) - 1) < 0.12, `${bend} against ${2 / impact}`);
  }
});
