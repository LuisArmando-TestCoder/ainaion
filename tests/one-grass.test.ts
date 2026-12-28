/** @central Every planet grows the same grass. These tests hold that the blades of all planets are stood up by the same program, apart from the numbers of the planet, that grass in sand leans and closes like grass in a meadow, and that nothing outside the shared shader and its one pass draws blades of its own. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { grassDrawWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { CLUMPS, layoutOf, STRANDS, type GrassLayer } from '../src/engine/world/grass-field.ts';
import { FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import type { PlanetRecipe } from '../src/engine/world/planet-recipe.ts';
import { ALL_GRASS } from '../src/engine/world/sand-grass.ts';
import { STRANGE } from './support/strange-planet.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const SOURCES = 'src';
const drawnOn = (recipe: PlanetRecipe, layer: GrassLayer): string => grassDrawWgsl({ recipe, seed: WORLD_SEED }, layoutOf(layer, recipe.shape.radius));
const programOf = (shader: string): string => shader.slice(shader.indexOf('fn bladeVertex('), shader.indexOf('@fragment')).replace(/\d+(\.\d+)?/g, '#');
const sourcesWith = (pattern: RegExp): readonly string[] => readdirSync(SOURCES, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts') && pattern.test(readFileSync(join(SOURCES, name), 'utf8')));

test('every grass of every planet is stood up by the same program', () => {
  for (const layer of ALL_GRASS) {
    const programs = new Set([FIRST_PLANET, VOLUNA_OF_THE_WORLD, STRANGE].map((recipe) => programOf(drawnOn(recipe, layer))));
    assert.equal(programs.size, 1, layer.name);
  }
});

test('every grass turns to whoever looks at it, and closes over the ground far off', () => {
  for (const layer of ALL_GRASS) assert.match(drawnOn(FIRST_PLANET, layer), /let bend = leanSeen\(/, layer.name);
  for (const layer of ALL_GRASS.filter(({ tufts }) => tufts > 1)) assert.deepEqual([layer.segments, layer.strays, layer.swells, layer.staysWhole], [CLUMPS.segments, CLUMPS.strays, CLUMPS.swells, true], layer.name);
  for (const layer of ALL_GRASS.filter((one) => one.tufts === 1 && one !== STRANDS)) assert.ok(layer.thinning && layer.slims, layer.name);
});

test('no planet and no other pass draws blades of its own', () => {
  assert.deepEqual(sourcesWith(/fn bladeVertex\(/), ['engine/gpu/shaders/grass.wgsl.ts']);
  assert.deepEqual(sourcesWith(/grassDrawWgsl\(plan, /), ['engine/gpu/grass-pass.ts']);
  assert.deepEqual(sourcesWith(/@vertex/).filter((name) => name.startsWith('engine/world/planets/')), []);
});
