/** @central The grasslands of a planet hold only grass and a few little flowers, and the grass underfoot has no bald places. These tests hold that no tree, bush or flower stands on them, that their land rolls in broad swells and stays under the ceiling of the planet, that dry ground on Voluna turns to straw and never to sand, that a picture that saves work still keeps the turf closed, and that the first planet knows of none of it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flowerScatterWgsl } from '../src/engine/gpu/shaders/flower.wgsl.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { FLOWERS } from '../src/engine/world/flora.ts';
import { BLADES, layoutOf } from '../src/engine/world/grass-field.ts';
import { buildPlanet, FIRST_PLANET, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { VOLUNA_TURF } from '../src/engine/world/planets/voluna.ts';
import { createWoods } from '../src/engine/world/woodland/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const FAR = 1000;
const TURN = Math.PI * (3 - Math.sqrt(5));
const plan = { recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED };
const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const { radius, terrainCeiling } = VOLUNA_OF_THE_WORLD.shape;
const { prairie } = VOLUNA_OF_THE_WORLD.places(WORLD_SEED);

const spread = (count: number): readonly Vec3[] => Array.from({ length: count }, (_, index) => {
  const y = 1 - (2 * index + 1) / count;
  const around = Math.sqrt(1 - y * y);
  return [around * Math.cos(index * TURN), y, around * Math.sin(index * TURN)];
});

test('nothing taller than grass and its little flowers stands on the prairie, and the big flowers keep out of it as well', () => {
  const woods = createWoods(planet, { isClear: () => true, pathMetres: () => FAR });
  const around = (['standing', 'low'] as const).flatMap((storey) => woods.plotsNear(prairie!.up, 60).flatMap((plot) => woods.plotAt(plot, storey).plants));
  assert.equal(around.length, 0);
  assert.equal(VOLUNA_OF_THE_WORLD.clearings!.measure(prairie!.up, WORLD_SEED), 1);
  assert.match(flowerScatterWgsl(plan, layoutOf(FLOWERS, radius)), /1\.0 - openToTheSky\(direction\)/);
});

test('the land of Voluna stays under its ceiling', () => {
  const highest = spread(40000).reduce((most, up) => Math.max(most, surfaceRadius(planet, up) - radius), 0);
  assert.ok(highest > 40 && highest < terrainCeiling - 8, `${highest} m`);
});

test('dry ground on Voluna turns to straw and never to sand, and on the first planet it still does', () => {
  const sandOn = (one: typeof planet): number => spread(4000).reduce((most, up) => Math.max(most, one.biomeAt(scale(up, surfaceRadius(one, up)), normalize(up)).sand), 0);
  assert.equal(sandOn(planet), 0);
  assert.equal(sandOn(buildPlanet(WORLD_SEED, FIRST_PLANET)), 1);
});

test('the turf of Voluna stays closed when the picture saves work, and the first planet thins as before', () => {
  const layout = layoutOf(BLADES, radius);
  assert.ok(VOLUNA_TURF.leastShare * VOLUNA_TURF.widest > 1);
  assert.match(grassScatterWgsl(plan, layout), new RegExp(`max\\(${VOLUNA_TURF.leastShare}, frame\\.tree\\.w\\)`));
  assert.match(grassDrawWgsl(plan, layout), /BLADE_WIDTH.* \* mix\(1\.8\d*, 1\.35\d*, frame\.tree\.w\)/);
  const first = { recipe: FIRST_PLANET, seed: WORLD_SEED };
  assert.match(grassScatterWgsl(first, layout), /max\(0\.1, frame\.tree\.w\)/);
  assert.doesNotMatch(grassDrawWgsl(first, layout), /BLADE_WIDTH.*frame\.tree\.w/);
});

test('where grass grows the floor has its colour, by the rule of the engine and not by the care of a biome', () => {
  const layout = layoutOf(BLADES, radius);
  const [from] = VOLUNA_TURF.rootsIn;
  const [floorIsGrass, bladesFull] = VOLUNA_TURF.keepsPaths;
  assert.ok(from > 0.5 && floorIsGrass < bladesFull);
  const strange = { recipe: { ...FIRST_PLANET, turf: VOLUNA_TURF }, seed: WORLD_SEED };
  const turfed = buildPlanet(WORLD_SEED, strange.recipe);
  assert.ok(spread(2000).every((up) => turfed.biomeAt(scale(up, surfaceRadius(turfed, up)), up).sand === 0));
  for (const one of [plan, strange]) {
    assert.match(grassScatterWgsl(one, layout), new RegExp(`smoothstep\\(${from}, ${VOLUNA_TURF.rootsIn[1]}, biome\\.meadow\\) \\* bladesOn\\(`));
    assert.match(terrainWgsl(one), /tone\), grassColor, grassyFloor\(grown\)\)/);
  }
  assert.match(terrainWgsl({ recipe: FIRST_PLANET, seed: WORLD_SEED }), /fn grassyFloor\(grown: f32\) -> f32 \{\s+return grown;/);
});

test('the prairie rolls without a cliff', () => {
  const stride = 1 / radius;
  const { up, toward } = prairie!;
  const line = Array.from({ length: 600 }, (_, index) => surfaceRadius(planet, normalize([0, 1, 2].map((axis) => up[axis]! + toward[axis]! * (index - 150) * stride) as unknown as Vec3)));
  const inside = line.slice(1).map((height, index) => Math.abs(height - line[index]!));
  assert.ok(Math.max(...inside.slice(0, 300)) < 0.6, `${Math.max(...inside.slice(0, 300))} m in one metre`);
  assert.ok(Math.max(...line.slice(0, 300)) - Math.min(...line.slice(0, 300)) > 6);
});
