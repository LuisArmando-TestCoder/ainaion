/** @central The grasslands of a planet hold only grass and a few little flowers, and the grass underfoot has no bald places. These tests hold that no tree, bush or flower stands on them, that their land rolls in broad swells and stays under the ceiling of the planet, that dry ground on Voluna turns to straw and never to sand, and that a picture that saves work still keeps the turf of every planet closed. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flowerScatterWgsl } from '../src/engine/gpu/shaders/flower.wgsl.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { FLOWERS } from '../src/engine/world/flora.ts';
import { BLADES, layoutOf } from '../src/engine/world/grass-field.ts';
import { buildPlanet, FIRST_PLANET, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { TURF } from '../src/engine/world/meadow-paint.ts';
import { VOLUNA_KEEPS_PATHS } from '../src/engine/world/planets/voluna.ts';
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

const layout = layoutOf(BLADES, radius);
const first = { recipe: FIRST_PLANET, seed: WORLD_SEED };

test('the turf of every planet stays closed when the picture saves work', () => {
  assert.ok(TURF.leastShare * TURF.widest > 1);
  for (const one of [plan, first]) {
    assert.match(grassScatterWgsl(one, layout), new RegExp(`max\\(${TURF.leastShare}, frame\\.tree\\.w\\)`));
    assert.match(grassDrawWgsl(one, layout), /BLADE_WIDTH.* \* mix\(2\.2\d*, 1\.35\d*, frame\.tree\.w\)/);
  }
});

test('where grass grows the floor has its colour, by the rule of the engine and not by the care of a biome', () => {
  const [from, full] = TURF.rootsIn;
  assert.ok(from > 0.5);
  for (const one of [plan, first]) assert.match(grassScatterWgsl(one, layout), new RegExp(`smoothstep\\(${from}, ${full}, biome\\.meadow\\) \\* bladesOn\\(`));
});

test('a planet chooses whether dry ground turns to straw and whether a path keeps its grass', () => {
  const [floorIsGrass, bladesFull] = VOLUNA_KEEPS_PATHS;
  assert.ok(floorIsGrass < bladesFull);
  const turned = buildPlanet(WORLD_SEED, { ...FIRST_PLANET, driesToStraw: true });
  assert.ok(spread(2000).every((up) => turned.biomeAt(scale(up, surfaceRadius(turned, up)), up).sand === 0));
  assert.match(terrainWgsl(plan), /fn grassyFloor\(grown: f32\) -> f32 \{\s+return smoothstep/);
  assert.match(terrainWgsl(first), /fn grassyFloor\(grown: f32\) -> f32 \{\s+return grown;/);
});

test('the prairie rolls without a cliff', () => {
  const stride = 1 / radius;
  const { up, toward } = prairie!;
  const line = Array.from({ length: 600 }, (_, index) => surfaceRadius(planet, normalize([0, 1, 2].map((axis) => up[axis]! + toward[axis]! * (index - 150) * stride) as unknown as Vec3)));
  const inside = line.slice(1).map((height, index) => Math.abs(height - line[index]!));
  assert.ok(Math.max(...inside.slice(0, 300)) < 0.6, `${Math.max(...inside.slice(0, 300))} m in one metre`);
  assert.ok(Math.max(...line.slice(0, 300)) - Math.min(...line.slice(0, 300)) > 6);
});
