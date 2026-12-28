/** @central Every cloud on every planet is coloured in one place, cloud-light.wgsl.ts. A walk through clouds may only say how much light arrives, and a planet may only say what shape its clouds have; whoever adds a colour of its own fails here. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { CLOUD_LIGHT, CLOUD_LIGHT_WGSL } from '../src/engine/gpu/shaders/cloud-light.wgsl.ts';
import { SUNSET_TOWERS } from '../src/engine/world/cloudscape.ts';
import { COMPARED } from '../verify/compared-planets.ts';
import { shadersOf } from '../verify/shader-sources.ts';

const SEED = 7;
const ENGINE = 'src/engine';
const HOME_OF_COLOUR = 'cloud-light.wgsl.ts';
const SHAPE_ONLY = ['bottom', 'deck', 'partsOver', 'thickness', 'top', 'towers'];
const CLOUD_WALK = /fn (?:marchClouds|marchCloudscape|\w*cloudsFar)\([\s\S]*?\n\}/g;
const COLOURED = /let (?:lit|source) = (?:\w+_)?cloudLight\(/;
const OWN_COLOUR = /\b(?:shadeTint|lightTint|eveningSky\(|painted\()/;

const planets = Object.entries(COMPARED).map(([name, recipe]) => [name, shadersOf({ recipe, seed: SEED })] as const);

const walksIn = (shaders: Readonly<Record<string, string>>): readonly (readonly [string, string])[] => Object.entries(shaders).flatMap(([name, code]) => [...code.matchAll(CLOUD_WALK)].map(([walk]) => [name, walk] as const));

test('every walk through clouds takes its colour from the shared light, on every planet', () => {
  for (const [planet, shaders] of planets) {
    const walks = walksIn(shaders);
    assert.ok(walks.length >= 3, `${planet}: only ${walks.length} walks found`);
    for (const [shader, walk] of walks) {
      assert.match(walk, COLOURED, `${planet}, ${shader}: colour the cloud with cloudLight`);
      assert.doesNotMatch(walk, OWN_COLOUR, `${planet}, ${shader}: a cloud keeps a colour of its own`);
    }
  }
});

test('the shared light is the same text in the sky of every planet', () => {
  for (const [planet, shaders] of planets) assert.equal(shaders['sky']!.split(CLOUD_LIGHT_WGSL).length, 2, planet);
});

test('nothing else in the engine reads the colours of clouds', () => {
  const files = readdirSync(ENGINE, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'));
  const readers = files.filter((file) => /\bEVENING_SKY\.cloud(?:Sun|Shade)\b/.test(readFileSync(join(ENGINE, file), 'utf8')));
  assert.deepEqual(readers.map((file) => file.split('/').at(-1)).sort(), [HOME_OF_COLOUR]);
});

test('a planet says what shape its clouds have and never what colour', () => {
  for (const clouds of [SUNSET_TOWERS, ...Object.values(COMPARED).flatMap((recipe) => recipe.clouds ?? [])]) {
    for (const key of Object.keys(clouds)) assert.ok(SHAPE_ONLY.includes(key), `${key} is not a shape: colours belong in ${HOME_OF_COLOUR}`);
  }
});

test('the shade of a cloud holds at least the whole light of the sky, so it is never grey', () => {
  assert.ok(CLOUD_LIGHT.skyGain >= 1);
});

test('the evening comes to every planet, whatever its size', () => {
  for (const [name, recipe] of Object.entries(COMPARED)) {
    const { sky, fog, 'salt film': film } = shadersOf({ recipe, seed: SEED });
    for (const code of [sky, fog, film]) assert.ok(code!.includes(`radius - ${recipe.shape.radius.toFixed(4)}`), `${name}: the evening is measured from the ground of another planet`);
  }
});
