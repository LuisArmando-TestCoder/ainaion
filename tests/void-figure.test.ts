import assert from 'node:assert/strict';
import { test } from 'node:test';
import { figureWgsl } from '../src/engine/gpu/shaders/figure.wgsl.ts';
import { haloBearings, haloStrength, pixelsAt, VOID_FIGURE } from '../src/engine/world/void-figure.ts';

test('the being is drawn as pure black with its mark and never asks for light', () => {
  const shader = figureWgsl(7, 4);
  assert.match(shader, /return vec4f\(0\.0, 0\.0, 0\.0, VOID_MARK\);/);
  assert.doesNotMatch(shader, /litSurface|frame\.sun|albedo/);
  assert.ok(VOID_FIGURE.mark < VOID_FIGURE.markBelow && VOID_FIGURE.markBelow < 1);
});

test('the halo looks for the silhouette evenly in every direction, so no angle loses its rim', () => {
  const bearings = haloBearings();
  bearings.forEach(([x, y]) => assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9));
  const sum = bearings.reduce(([sx, sy], [x, y]) => [sx + x, sy + y], [0, 0]);
  assert.ok(Math.hypot(sum[0]!, sum[1]!) < 1e-9);
  assert.ok(bearings.length >= 8);
});

test('the rim glows only outside the body and is already full beside a straight edge', () => {
  assert.equal(haloStrength(true, VOID_FIGURE.bearings), 0);
  assert.equal(haloStrength(false, 0), 0);
  assert.equal(haloStrength(false, VOID_FIGURE.bearings / 2), 1);
  assert.ok(haloStrength(false, 1) > 0);
});

test('the rim stays a thin line at any resolution and never thinner than a pixel', () => {
  assert.equal(pixelsAt(VOID_FIGURE.rimPixels, VOID_FIGURE.referenceHeight), VOID_FIGURE.rimPixels);
  assert.equal(pixelsAt(VOID_FIGURE.rimPixels, 2 * VOID_FIGURE.referenceHeight), 2 * VOID_FIGURE.rimPixels);
  assert.equal(pixelsAt(VOID_FIGURE.rimPixels, 90), 1);
  assert.ok(VOID_FIGURE.rimPixels < VOID_FIGURE.glowPixels && VOID_FIGURE.rimPixels <= 2);
});
