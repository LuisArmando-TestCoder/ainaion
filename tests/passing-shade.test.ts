/** @central Proves the shade that moves every frame holds still under a moving being, fades with the sun, and is never stored by anything that scatters. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dot, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { LATTICE_METRES, onWholeTexels, sunAxes } from '../src/engine/world/sun-lens.ts';
import { hasSkyMoved, shadeLens, withoutPassingShade } from '../src/engine/gpu/passing-shade.ts';
import { PASSING_SHADE } from '../src/engine/gpu/shaders/passing-shade-look.ts';

const SHADERS = new URL('../src/engine/gpu/shaders/', import.meta.url);
const HIGH_SUN = normalize([0.3, 0.9, 0.2]);
const GROUND: Vec3 = [0, 420, 0];
const { meadow } = PASSING_SHADE;
const CORNER: Vec3 = [0, Math.round(420 / LATTICE_METRES) * LATTICE_METRES, 0];

test('the axes across the sun are square to it and to each other', () => {
  for (const sun of [HIGH_SUN, normalize([0, 1, 0]), normalize([0.99, 0.01, 0])]) {
    const { right, over } = sunAxes(sun);
    for (const [a, b] of [[right, over], [right, sun], [over, sun]] as const) assert.ok(Math.abs(dot(a, b)) < 1e-9);
    assert.ok(Math.abs(dot(right, right) - 1) < 1e-9);
  }
});

test('the picture of the shade moves by whole texels, so shadows do not crawl as the being walks', () => {
  const axes = sunAxes(HIGH_SUN);
  const texel = (2 * meadow.reach) / meadow.pixels;
  for (let step = 0; step < 40; step++) {
    const middle = onWholeTexels([step * 0.0137, 420, step * 0.0071], axes, texel);
    for (const axis of [axes.right, axes.over]) {
      const texels = dot(sub(middle, CORNER), axis) / texel;
      assert.ok(Math.abs(texels - Math.round(texels)) < 1e-4);
    }
  }
});

test('grass shades the ground under a high sun, and not at night nor from far off', () => {
  const beside: Vec3 = [0, 422, 5];
  assert.equal(shadeLens(GROUND, beside, HIGH_SUN).meadow[3], 1);
  assert.equal(shadeLens(GROUND, beside, normalize([0.9, -0.3, 0])).meadow[3], 0);
  assert.equal(shadeLens(GROUND, [0, 420 + meadow.seenWithin * 2, 0], HIGH_SUN).meadow[3], 0);
  assert.equal(shadeLens(GROUND, beside, normalize([0.9, -0.3, 0])).cloudsHeld, 0);
});

test('nothing that scatters may read shade that moves every frame', () => {
  const passing = /passingShade|meadowShadeMap|cloudShade\(|PASSING_SHADE_WGSL|SUN_VISIBILITY_WGSL/;
  for (const file of readdirSync(SHADERS)) {
    const source = readFileSync(new URL(file, SHADERS), 'utf8');
    for (const [, scatter] of source.matchAll(/export function \w*[sS]catterWgsl[^{]*\{([\s\S]*?)\n\}/g)) assert.doesNotMatch(scatter!, passing, file);
  }
});

test('the shade of the clouds is drawn again only once the sun or the clouds have moved enough to be seen', () => {
  const sky = { sun: HIGH_SUN, cloudDrift: [0, 0, 0] as const, cloudCoverage: 0.5 };
  assert.equal(hasSkyMoved(undefined, sky), true);
  assert.equal(hasSkyMoved(sky, { ...sky, cloudDrift: [0.0001, 0, 0] }), false);
  assert.equal(hasSkyMoved(sky, { ...sky, cloudDrift: [0.01, 0, 0] }), true);
  assert.equal(hasSkyMoved(sky, { ...sky, cloudCoverage: 0.6 }), true);
  assert.equal(hasSkyMoved(sky, { ...sky, sun: normalize([HIGH_SUN[0] + 0.1, HIGH_SUN[1], HIGH_SUN[2]]) }), true);
});

test('the shade of the clouds is drawn for as long as the sun can glint on water, long after the ground stops reading it', () => {
  const at = (height: number) => shadeLens(GROUND, [0, 422, 5], [Math.sqrt(1 - height ** 2), height, 0]);
  for (const height of [-0.05, 0, 0.03]) assert.deepEqual([at(height).areCloudsDrawn, at(height).cloudsHeld], [true, 0]);
  assert.equal(at(-0.3).areCloudsDrawn, false);
});

test('where nobody draws the maps of passing shade, no shade is read from them', () => {
  const lens = shadeLens(GROUND, [0, 422, 5], HIGH_SUN);
  const plain = withoutPassingShade(lens);
  assert.ok(lens.cloudsHeld > 0 && lens.meadow[3] > 0);
  assert.deepEqual([plain.cloudsHeld, plain.meadow[3]], [0, 0]);
  assert.deepEqual([plain.right, plain.over, plain.meadow.slice(0, 3)], [lens.right, lens.over, lens.meadow.slice(0, 3)]);
  assert.deepEqual([lens.areCloudsDrawn, plain.areCloudsDrawn], [true, false]);
  assert.match(readFileSync('src/engine/gpu/renderer.ts', 'utf8'), /const shade = among \? withoutPassingShade\(/);
});
