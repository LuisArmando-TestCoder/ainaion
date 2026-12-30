import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ATMOSPHERE, EARTH_ATMOSPHERE_KM, EARTH_MEDIA_PER_KM, scaleMedia } from '../src/engine/world/atmosphere.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a));

test('scaling the atmosphere keeps every vertical optical depth equal to Earth', () => {
  for (const unitsPerKm of [0.01, 0.95, 3]) {
    const scaled = scaleMedia(EARTH_MEDIA_PER_KM, unitsPerKm);
    EARTH_MEDIA_PER_KM.rayleighScattering.forEach((sigma, i) => {
      assert.ok(close(scaled.rayleighScattering[i]! * scaled.rayleighHeight, sigma * EARTH_MEDIA_PER_KM.rayleighHeight));
      assert.ok(close(scaled.ozoneAbsorption[i]! * scaled.ozoneWidth, EARTH_MEDIA_PER_KM.ozoneAbsorption[i]! * EARTH_MEDIA_PER_KM.ozoneWidth));
    });
    assert.ok(close(scaled.mieScattering * scaled.mieHeight, EARTH_MEDIA_PER_KM.mieScattering * EARTH_MEDIA_PER_KM.mieHeight));
    assert.equal(scaled.mieG, EARTH_MEDIA_PER_KM.mieG);
  }
});

test('the planet atmosphere is Earth scaled to the planet atmosphere height', () => {
  const unitsPerKm = PLANET.atmosphereHeight / EARTH_ATMOSPHERE_KM;
  assert.ok(close(ATMOSPHERE.rayleighHeight, EARTH_MEDIA_PER_KM.rayleighHeight * unitsPerKm));
  assert.ok(ATMOSPHERE.ozoneCenter + ATMOSPHERE.ozoneWidth / 2 < PLANET.atmosphereHeight);
});

test('the cloud layer floats above every peak and inside the air, so no camera height can hide it', async () => {
  const { CLOUD_LAYER } = await import('../src/engine/gpu/shaders/clouds.wgsl.ts');
  const { PLANET } = await import('../src/engine/world/terrain-params.ts');
  const CAMERA_HEADROOM = 6;
  assert.ok(CLOUD_LAYER.bottom > PLANET.terrainCeiling + CAMERA_HEADROOM);
  assert.ok(CLOUD_LAYER.top < PLANET.atmosphereHeight);
});

test('land at the same share of the way to the horizon is seen through as much air on a planet of any size', async () => {
  const { airShare } = await import('../src/engine/world/atmosphere.ts');
  const { VOLUNA_SHAPE } = await import('../src/engine/world/planets/voluna.ts');
  const horizon = (radius: number, height: number): number => Math.sqrt(height * (2 * radius + height));
  const share = airShare(VOLUNA_SHAPE.radius);
  assert.equal(airShare(PLANET.radius), 1);
  assert.ok(Math.abs(horizon(VOLUNA_SHAPE.radius, 60) * share - horizon(PLANET.radius, 60 * share)) < 1e-6);
});
