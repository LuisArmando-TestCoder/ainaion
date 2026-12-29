/** @central Every planet grows the same grass. These tests hold that the blades of all planets are stood up by the same program, apart from the numbers of the planet, and on all soils apart from their light and air, that every one of them leans and closes the same way, and that nothing outside the shared shader and its one pass draws blades of its own. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { grassDrawWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { OPEN_LAND, sodsIn, type Soil, TEMPLE_FLOORS } from '../src/engine/gpu/shaders/grass-soils.wgsl.ts';
import { CAVE_WEATHER, RIFT_WEATHER } from '../src/engine/gpu/shaders/lawn-light.wgsl.ts';
import { CLUMPS, GRASS_LAYERS, layoutOf, STRANDS, type GrassLayer } from '../src/engine/world/grass-field.ts';
import { FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import type { PlanetRecipe } from '../src/engine/world/planet-recipe.ts';
import { STRANGE } from './support/strange-planet.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const SOILS = { 'temple floors': TEMPLE_FLOORS, rift: sodsIn(RIFT_WEATHER), cave: sodsIn(CAVE_WEATHER), sanctuaries: sodsIn(OPEN_LAND.weather) } as const;
const SOURCES = 'src';
const drawnOn = (recipe: PlanetRecipe, layer: GrassLayer): string => grassDrawWgsl({ recipe, seed: WORLD_SEED }, layoutOf(layer, recipe.shape.radius));
const programOf = (shader: string): string => shader.slice(shader.indexOf('fn bladeVertex('), shader.indexOf('@fragment')).replace(/\d+(\.\d+)?/g, '#');
const sourcesWith = (pattern: RegExp): readonly string[] => readdirSync(SOURCES, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts') && pattern.test(readFileSync(join(SOURCES, name), 'utf8')));

test('every grass of every planet is stood up by the same program', () => {
  for (const layer of GRASS_LAYERS) {
    const programs = new Set([FIRST_PLANET, VOLUNA_OF_THE_WORLD, STRANGE].map((recipe) => programOf(drawnOn(recipe, layer))));
    assert.equal(programs.size, 1, layer.name);
  }
});

test('every soil grows the grass of the open meadows: only the light, the air and what a soil adds of its own differ', () => {
  const plan = { recipe: FIRST_PLANET, seed: WORLD_SEED };
  const onSoil = (layer: GrassLayer, soil: Soil): string => {
    const { air, sunned, sky, moonUp, more } = soil.weather;
    const shader = grassDrawWgsl(plan, layoutOf(layer, FIRST_PLANET.shape.radius), soil);
    const own = [[more.worked, ''], [more.seen, ''], [`tangentPart(${air}, up)`, 'AIR'], [`out.sunned = ${sunned};`, 'SUN'], [`out.sky = ${sky};`, 'SKY'], [`let moonUp = ${moonUp};`, 'MOON']] as const;
    return own.reduce((program, [written, named]) => (written === '' ? program : program.replace(written, named)), shader.slice(shader.indexOf('fn bladeVertex(')));
  };
  for (const layer of GRASS_LAYERS) for (const [name, soil] of Object.entries(SOILS)) assert.equal(onSoil(layer, soil), onSoil(layer, OPEN_LAND), `${layer.name} on ${name}`);
});

test('every grass turns to whoever looks at it, and closes over the ground far off', () => {
  for (const layer of GRASS_LAYERS) assert.match(drawnOn(FIRST_PLANET, layer), /let bend = leanSeen\(/, layer.name);
  for (const layer of GRASS_LAYERS.filter(({ tufts }) => tufts > 1)) assert.deepEqual([layer.segments, layer.strays, layer.swells, layer.staysWhole], [CLUMPS.segments, CLUMPS.strays, CLUMPS.swells, true], layer.name);
  for (const layer of GRASS_LAYERS.filter((one) => one.tufts === 1 && one !== STRANDS)) assert.ok(layer.thinning && layer.slims, layer.name);
});

test('no planet and no other pass draws blades of its own', () => {
  assert.deepEqual(sourcesWith(/fn bladeVertex\(/), ['engine/gpu/shaders/grass.wgsl.ts']);
  assert.deepEqual(sourcesWith(/grassDrawWgsl\(plan, /), ['engine/gpu/grass-pass.ts']);
  assert.deepEqual(sourcesWith(/@vertex/).filter((name) => name.startsWith('engine/world/planets/')), []);
});
