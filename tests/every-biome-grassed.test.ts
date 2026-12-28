/** @central No biome of any planet goes without the silky grass of the meadows. These tests walk over the whole of each planet and hold that every ground with room to stand on wears that grass over at least half of it, each in a colour of its own, that the mirror of salt and its mud, the stones of a river, steep rock and the edge of the sea stay bare, and that the grass of the rift and of its caves is combed, leans and shines by the same rules. A new biome that gets no grass fails here. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { CAVE_GRASS_WGSL, ROOTS_GRASS_WGSL } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import type { Biome } from '../src/engine/world/biome.ts';
import { CLUMPS, layoutOf } from '../src/engine/world/grass-field.ts';
import { buildPlanet, FIRST_PLANET, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { mostOf, type PlanetRecipe } from '../src/engine/world/planet-recipe.ts';
import { WILD_GROUNDS, WILD_GROWS, WILD_TURF, wildTurfAt } from '../src/engine/world/wild-turf.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const PLANETS = [FIRST_PLANET, VOLUNA_OF_THE_WORLD];
const SPOTS = 12000;
const SLOPE_METRES = 2;
const LEAST_GRASSED = 0.5;
const LEAST_SPOTS = 40;
const GRASSED = 0.55;
const [LEVEL, STEEP] = WILD_GROWS.onRockUntil;
const TURN = Math.PI * (3 - Math.sqrt(5));
const NOT_GROUNDS = ['dry', 'scree', 'straw'] as const;

interface Spot {
  readonly biome: Biome;
  readonly steepness: number;
  readonly kept: number;
  readonly overSea: number;
  readonly wild: number;
  readonly turf: number;
}

function spotsOf(recipe: PlanetRecipe): readonly Spot[] {
  const planet = buildPlanet(WORLD_SEED, recipe);
  const { radius } = recipe.shape;
  const ground = (up: Vec3): Vec3 => scale(up, surfaceRadius(planet, up));
  return Array.from({ length: SPOTS }, (_, index) => {
    const y = 1 - (2 * index + 1) / SPOTS;
    const around = Math.sqrt(1 - y * y);
    const up: Vec3 = [around * Math.cos(index * TURN), y, around * Math.sin(index * TURN)];
    const east = scale(anyPerpendicular(up), SLOPE_METRES / radius);
    const north = cross(up, east);
    const across = sub(ground(normalize(add(up, east))), ground(normalize(sub(up, east))));
    const along = sub(ground(normalize(add(up, north))), ground(normalize(sub(up, north))));
    const normal = normalize(cross(across, along));
    const steepness = 1 - Math.abs(dot(normal, up));
    const height = surfaceRadius(planet, up) - radius;
    const biome = planet.biomeAt(ground(up), scale(normal, Math.sign(dot(normal, up))));
    const own = wildTurfAt(recipe, biome, { up, steepness, height }, WORLD_SEED);
    const wild = own.sand + own.snow + own.rock;
    return { biome, steepness, kept: mostOf([...recipe.cover.salt, ...(recipe.stripes ? [] : recipe.cover.bare)], up, WORLD_SEED), overSea: height - recipe.terrain.seaLevel, wild, turf: biome.meadow + wild };
  });
}

for (const recipe of PLANETS) {
  const spots = spotsOf(recipe);

  test(`every ground of ${recipe.name} with room to stand on is grassed`, () => {
    const dry = spots.filter(({ overSea, steepness, kept }) => overSea > WILD_GROWS.overSea[1] && steepness < LEVEL && kept < 0.01);
    const grounds = Object.keys(spots[0]!.biome).filter((name) => !NOT_GROUNDS.some((other) => other === name)) as (keyof Biome)[];
    assert.ok(grounds.length >= WILD_GROUNDS.length + 1);
    const found = grounds.map((ground) => ({ ground, own: dry.filter(({ biome }) => biome[ground] > 0.7) })).filter(({ own }) => own.length > LEAST_SPOTS);
    assert.ok(found.some(({ ground }) => ground === 'meadow'));
    for (const { ground, own } of found) {
      const grassed = own.filter(({ turf }) => turf > GRASSED).length / own.length;
      assert.ok(grassed > LEAST_GRASSED, `${ground}: ${(grassed * 100).toFixed(0)}% of ${own.length} spots`);
    }
  });

  test(`salt, mud, river stones, steep rock and the edge of the sea of ${recipe.name} stay bare`, () => {
    const bare = spots.filter(({ overSea, steepness, kept, biome }) => kept > 0.99 || overSea < WILD_GROWS.overSea[0] || (biome.rock > 0.99 && steepness > STEEP));
    for (const { wild } of bare) assert.ok(wild < 0.01, `${wild}`);
  });

  test(`the ground of ${recipe.name} and its blades take the grass from the same place`, () => {
    const plan = { recipe, seed: WORLD_SEED };
    for (const shader of [grassScatterWgsl(plan, layoutOf(CLUMPS, recipe.shape.radius)), terrainWgsl(plan)]) {
      assert.match(shader, /= turfColor\(|\(turfColor\(/);
      assert.match(shader, /wildTurfOn\(direction, /);
    }
  });
}

test('each ground grows grass of its own colour', () => {
  const colours = [...WILD_GROUNDS.map((ground) => WILD_TURF[ground].sunny), ...PLANETS.map(({ meadow }) => meadow.sunny)];
  colours.forEach((one, index) => colours.slice(index + 1).forEach((other) => assert.ok(distanceBetween(one, other) > 0.12, `${one} and ${other}`)));
});

test('the grass of the rift and of its caves is the silk of the meadows', () => {
  for (const shader of [ROOTS_GRASS_WGSL, CAVE_GRASS_WGSL]) for (const rule of [/= leanSeen\(/, /= bladeSpine\(/, /flatToEye\(facing/, /= lawnLie\(/, /= lawnSheen\(/]) assert.match(shader, rule);
});

test('a planet without coloured ranges carries none of their shader, which was too long for one card', () => {
  const groundOf = (recipe: PlanetRecipe): string => terrainWgsl({ recipe, seed: WORLD_SEED });
  assert.equal(VOLUNA_OF_THE_WORLD.stripes, undefined);
  assert.doesNotMatch(groundOf(VOLUNA_OF_THE_WORLD), /fn stripedEarth\(/);
  assert.match(groundOf(FIRST_PLANET), /fn stripedEarth\(/);
});
