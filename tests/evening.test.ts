/** @central The evening: gold only while the sun is low and the eye is near the ground, sunlight that reddens as it sinks, hill shadows that reach far in few steps, mist that keeps to the valleys, and a place to watch it from at any time. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LONG_SHADOWS } from '../src/engine/gpu/shaders/terrain-field.wgsl.ts';
import { VALLEY_MIST } from '../src/engine/gpu/shaders/valley-mist-look.ts';
import { dot, normalize } from '../src/engine/math/vec3.ts';
import { ATMOSPHERE, longAir } from '../src/engine/world/atmosphere.ts';
import { biomeOnGround } from '../src/engine/world/ground-kind.ts';
import { buildPlanet, DAY_SECONDS, EVENING_SKY, EVENING_VIEW, eveningShare, eveningViewAt, PLANET, ringAround, sunDirection, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';

const FARTHEST_HILL_METRES = 110;
const planet = buildPlanet(WORLD_SEED);

test('the evening sky is whole at a low sun and gone by day, by night and from space', () => {
  assert.equal(eveningShare(0.1, 10), 1);
  assert.equal(eveningShare(0, 10), 1);
  assert.equal(eveningShare(0.5, 10), 0);
  assert.equal(eveningShare(-0.4, 10), 0);
  assert.equal(eveningShare(0.1, EVENING_SKY.goneByMetres), 0);
});

test('the evening comes and goes without a jump', () => {
  for (let height = -0.5; height < 0.5; height += 0.002) {
    assert.ok(Math.abs(eveningShare(height + 0.002, 10) - eveningShare(height, 10)) < 0.03, `a jump at ${height}`);
  }
});

test('beside the sun the sky is gold, overhead it is blue', () => {
  const [red, green, blue] = EVENING_SKY.gold;
  assert.ok(red > green && green > blue);
  assert.ok(EVENING_SKY.overhead[2] > EVENING_SKY.overhead[0] * 2);
});

test('sunlight crosses far more air at the horizon than from overhead', () => {
  const overhead = longAir(0, 1).length;
  assert.ok(Math.abs(overhead - PLANET.atmosphereHeight) < 1e-6);
  assert.ok(longAir(0, 0).length > 8 * overhead);
  assert.ok(ATMOSPHERE.rayleighScattering[2] > ATMOSPHERE.rayleighScattering[0]);
});

test('a hill shadow is followed as far on few steps as on many', () => {
  const { reachMetres, growsFromMetres, stepsNear, stepsFar } = LONG_SHADOWS;
  for (const steps of [stepsNear, stepsFar]) {
    const growth = (reachMetres / growsFromMetres) ** (1 / steps) - 1;
    let metres = 0.08;
    for (let step = 0; step < steps; step++) metres += Math.max((0.12 * 48) / steps, metres * growth);
    assert.ok(metres > FARTHEST_HILL_METRES, `${steps} steps reach only ${metres} m`);
  }
});

test('mist fills the low land and leaves the hills clear', () => {
  const height = (up: Parameters<typeof surfaceRadius>[1]): number => Math.max(surfaceRadius(planet, up) - PLANET.radius, TERRAIN.seaLevel);
  const spots = Array.from({ length: 400 }, (_, index) => {
    const y = 1 - (2 * (index + 0.5)) / 400;
    const turn = index * 2.399963;
    return normalize([Math.cos(turn) * Math.sqrt(1 - y * y), y, Math.sin(turn) * Math.sqrt(1 - y * y)]);
  });
  const depths = spots.map((up) => {
    const around = [0.3, 0.6, 0.85].flatMap((share) => ringAround(up, share * VALLEY_MIST.widthMetres, 8).map(height));
    return { height: height(up), under: around.reduce((sum, value) => sum + value, 0) / around.length + VALLEY_MIST.lidRises - height(up) };
  });
  const misted = (low: number, high: number): number => {
    const among = depths.filter((spot) => spot.height >= low && spot.height < high);
    return among.filter(({ under }) => under > VALLEY_MIST.thickensOver / 2).length / among.length;
  };
  assert.ok(misted(0, 7) > 0.5, 'the valleys are bare');
  assert.ok(misted(16, 60) < 0.25, 'the hills are drowned');
});

test('at any time there is somewhere to watch the evening, with the sun low ahead', () => {
  for (const share of [0, 0.2, 0.45, 0.7, 0.9]) {
    const seconds = share * DAY_SECONDS;
    const view = eveningViewAt(planet, seconds, () => true);
    assert.ok(view, `nowhere at ${seconds} s`);
    const sun = sunDirection(seconds);
    const sunHeight = dot(view.at, sun);
    assert.ok(sunHeight >= EVENING_VIEW.sunHeights[0] - 1e-6 && sunHeight <= EVENING_VIEW.sunHeights[2] + 1e-6);
    assert.ok(dot(view.at, sunDirection(seconds + 1)) < sunHeight, 'the sun is rising there');
    assert.ok(dot(view.toward, sun) > 0.9);
    assert.ok(biomeOnGround(planet, view.at).snow <= EVENING_VIEW.leastSnow);
  }
});
