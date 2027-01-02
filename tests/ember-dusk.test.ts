import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packEmberClouds } from '../src/engine/gpu/ember-pass.ts';
import { EMBER_CLOUD_FLOATS } from '../src/engine/gpu/shaders/ember.wgsl.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { createEmberDusk, EMBER_DUSK, emberHour, emberSites, FIRST_HOME, FIRST_NIGHT, nightStrength, PLANET, SKY_FRAME, sunDirection, sunOver, TERRAIN } from '../src/engine/world/index.ts';

const SEED = 7;
const dusks = createEmberDusk(SEED);
const standingAt = (up: Vec3, metresUp = 0): Vec3 => scale(up, PLANET.radius + TERRAIN.seaLevel + metresUp);
const spots = emberSites(SEED).filter((_, index) => index % 22 === 0).map(({ up }) => up);
const nightAt = (up: Vec3, sun: Vec3): number => nightStrength(FIRST_NIGHT, up, sun, { metresUp: 2, radius: PLANET.radius });
const [DUSK, DAWN] = [-0.5, 0.5];

test('embers burn at dusk only, never at dawn, noon or midnight', () => {
  assert.equal(emberHour(-0.1, DUSK), 1);
  assert.equal(emberHour(-0.1, DAWN), 0);
  assert.equal(emberHour(1, DUSK), 0);
  assert.equal(emberHour(-1, DUSK), 0);
});

test('the whole setting sun is seen before any fog or ember appears', () => {
  for (let elevation = 0.02; elevation <= 1; elevation += 0.01) assert.equal(emberHour(elevation, DUSK), 0);
});

test('ember dusk comes and goes through a day without a jump, and hands over to the midnight look without the two piling up', () => {
  let before: number | undefined;
  for (let seconds = 0; seconds <= 1440; seconds += 1) {
    const sun = sunDirection(seconds);
    const { elevation, rising } = sunOver(sun, FIRST_HOME);
    const now = emberHour(elevation, rising);
    if (before !== undefined) assert.ok(Math.abs(now - before) < 0.1, `jump at ${seconds}`);
    assert.ok(now * (1 - nightAt(FIRST_HOME, sun)) + nightAt(FIRST_HOME, sun) < 1.05, `both looks at ${seconds}`);
    before = now;
  }
});

test('the midnight look rules alone over every meadow, however low the sun stands there at midnight', () => {
  const steps = 48;
  for (const up of spots) {
    for (let step = 0; step < steps; step += 1) {
      const sun = sunDirection((step / steps) * 1440);
      const [ember, night] = [dusks.strengthOver(standingAt(up, 2), standingAt(up), sun), nightAt(up, sun)];
      assert.ok(ember + night < 1.05, 'both looks paint the same grass');
      if (night >= 1) assert.equal(ember, 0, 'embers still burn at midnight');
    }
  }
});

test('every cloud shown is in reach, above the sea and no more are shown than the buffer holds', () => {
  const shown = spots.flatMap((up) => {
    const { strength, clouds } = dusks.over(standingAt(up, 3), standingAt(up), normalize(add(up, scale(SKY_FRAME.axis, 50))));
    assert.ok(strength >= 0 && strength <= 1);
    assert.ok(clouds.length <= EMBER_DUSK.shownSites);
    return clouds.map((cloud) => ({ cloud, standing: standingAt(up) }));
  });
  for (const { cloud, standing } of shown) {
    assert.ok(distanceBetween(cloud.centre, standing) <= EMBER_DUSK.seenWithin);
    assert.ok(length(cloud.centre) >= PLANET.radius + TERRAIN.seaLevel + EMBER_DUSK.lowestMetres - 1e-6);
  }
});

test('over a meadow at dusk the clouds stand still and burn brighter towards the sunset', () => {
  const home = spots.find((up) => dusks.strengthOver(standingAt(up, 3), standingAt(up), duskSunOver(up)) > 0.9)!;
  const sun = duskSunOver(home);
  const seen = dusks.over(standingAt(home, 3), standingAt(home), sun);
  const stepped = normalize(add(home, scale(normalize(sub(sun, home)), 1 / PLANET.radius)));
  const after = dusks.over(standingAt(stepped, 3), standingAt(stepped), sun);
  const kept = seen.clouds.filter(({ centre }) => after.clouds.some((cloud) => distanceBetween(cloud.centre, centre) < 1e-9));
  assert.ok(seen.clouds.length > 10 && kept.length > seen.clouds.length * 0.8);
  const near = seen.clouds.filter(({ centre }) => distanceBetween(centre, standingAt(home)) < EMBER_DUSK.seenWithin * 0.6);
  const mean = (isAhead: boolean): number => {
    const lights = near.filter(({ centre }) => dot(sub(centre, standingAt(home)), seen.toward) > 0 === isAhead).map(({ light }) => light);
    return lights.reduce((sum, light) => sum + light, 0) / lights.length;
  };
  assert.ok(mean(true) > mean(false));
});

test('clouds are packed in the order the shader reads them', () => {
  const out = new Float32Array(EMBER_CLOUD_FLOATS);
  assert.equal(packEmberClouds([{ centre: [1, 2, 3], along: [4, 5, 6], halfLength: 7, light: 0.5, seed: 0.25 }], 0.5, out), 1);
  assert.deepEqual([...out], [1, 2, 3, 0.25, 4, 5, 6, 7, 0.25, 0, 0, 0]);
});

function duskSunOver(up: Vec3): Vec3 {
  const suns = Array.from({ length: 1440 }, (_, seconds) => sunDirection(seconds));
  const darkness = (sun: Vec3): number => {
    const { elevation, rising } = sunOver(sun, up);
    return emberHour(elevation, rising);
  };
  return suns.reduce((best, sun) => (darkness(sun) > darkness(best) ? sun : best));
}
