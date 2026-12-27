/** @central The engine must not know any planet by name. A planet unlike the first is grown, walked on and jumped from here, and FIRST_PLANET_ONLY names the engine files that still lean on the numbers of the first planet. That list may only shrink: a new file belongs in a recipe, or takes the planet as an argument. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { distanceBetween, length, normalize, type Vec3 } from '../src/engine/math/index.ts';
import { biomeWgsl } from '../src/engine/gpu/shaders/biome.wgsl.ts';
import { flowerScatterWgsl } from '../src/engine/gpu/shaders/flower.wgsl.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { FLOWERS } from '../src/engine/world/flora.ts';
import { BLADES, layoutOf } from '../src/engine/world/grass-field.ts';
import { createSimulation, planetGround } from '../src/engine/physics/index.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { buildPlanet, FACES, FIRST_PLANET, firstPlan, heightOf, heightWgsl, mostOf, seaRadiusOf, surfaceRadius, twin } from '../src/engine/world/index.ts';
import { groundsUnder } from '../src/engine/world/woodland/grounds.ts';
import { FIRST_PLANET_ONLY } from './support/first-planet-only.ts';
import { LARGE } from './support/large-planet.ts';
import { BOWL_FLOOR, IN_THE_BOWL, STRANGE } from './support/strange-planet.ts';

const SEED = 11;
const STEP = 1 / 60;
const NAMES_THE_FIRST = /\b(PLANET|TERRAIN|BIOME|SEA_RADIUS|WORLD_WGSL|FIRST_PLANET\w*|firstPlan)\b/;

const sourceFiles = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sourceFiles(join(folder, entry.name)) : entry.name.endsWith('.ts') ? [join(folder, entry.name)] : []));

function directions(count: number): Vec3[] {
  const dice = createRng(SEED);
  return Array.from({ length: count }, () => normalize([dice() - 0.5, dice() - 0.5, dice() - 0.5]));
}

function jumpHeight(gravityOfPlanet: 'first' | 'strange'): number {
  const planet = gravityOfPlanet === 'first' ? buildPlanet(SEED) : buildPlanet(SEED, STRANGE);
  const start = directions(4000).find((up) => {
    const [here, ...around] = [up, ...directions(6).map((way) => normalize([up[0] + way[0] * 0.004, up[1] + way[1] * 0.004, up[2] + way[2] * 0.004]))].map((at) => surfaceRadius(planet, at));
    return here! > seaRadiusOf(planet) + 1 && around.every((radius) => Math.abs(radius - here!) < 0.2);
  })!;
  const simulation = createSimulation(planetGround(planet), start, [0.3, 0.2, 0.9]);
  const floor = length(simulation.walker().position);
  let highest = 0;
  for (let tick = 0; tick < 180; tick++) {
    simulation.step({ forward: 0, turn: 0, jump: tick > 20 && tick < 60 }, STEP);
    highest = Math.max(highest, length(simulation.walker().position) - floor);
  }
  return highest;
}

test('another recipe grows another planet, whole and without seams', () => {
  const planet = buildPlanet(SEED, STRANGE);
  for (const up of directions(3000)) {
    const radius = surfaceRadius(planet, up);
    assert.ok(Number.isFinite(radius) && Math.abs(radius - STRANGE.shape.radius) < STRANGE.shape.terrainCeiling);
  }
  for (const { normal, right } of FACES) {
    const edge = (tilt: number): Vec3 => normalize([0, 1, 2].map((axis) => normal[axis]! * (1 + tilt) + right[axis]! * (1 - tilt)) as unknown as Vec3);
    const [one, other] = [edge(1e-7), edge(-1e-7)];
    assert.ok(distanceBetween(one, other) < 1e-6 && Math.abs(surfaceRadius(planet, one) - surfaceRadius(planet, other)) < 0.05, 'two faces meet at one height');
  }
});

test('the land has the forms its own recipe lists, in their order, and none of the first planet', () => {
  const planet = buildPlanet(SEED, STRANGE);
  assert.ok(Math.abs(surfaceRadius(planet, IN_THE_BOWL) - STRANGE.shape.radius - BOWL_FLOOR) < 1e-3);
  assert.equal(mostOf(STRANGE.cover.salt, IN_THE_BOWL, SEED), 1);
  const wgsl = heightWgsl({ recipe: STRANGE, seed: SEED });
  assert.match(wgsl, /intoBowl\(terraced\(wildHeight\(p, 11u\), direction\), direction\)/);
  assert.equal(wgsl.match(/fn bowlShare/g)?.length, 1);
  assert.doesNotMatch(wgsl, /sierra|mount|garden/i);
});

test('growing another planet leaves the first as it was', () => {
  const spots = directions(400);
  const heights = (): number[] => spots.map((up) => surfaceRadius(buildFirst, up));
  const buildFirst = buildPlanet(SEED);
  const before = heights();
  buildPlanet(SEED, STRANGE);
  const again = heightOf(firstPlan(SEED).recipe);
  assert.deepEqual(heights(), before);
  assert.notEqual(again(10, 400, 3, SEED), heightOf(STRANGE)(10, 400, 3, SEED));
});

test('one jump carries higher where the recipe pulls less', () => {
  const [first, strange] = [jumpHeight('first'), jumpHeight('strange')];
  const share = strange / first;
  assert.ok(first > 0.3 && share > 1.8 && share < 9.8 / STRANGE.mechanics.gravity + 0.6, `${first.toFixed(2)} m on the first, ${strange.toFixed(2)} m on the other`);
});

test('no further engine file leans on the first planet', () => {
  const leaning = sourceFiles('src/engine').filter((file) => NAMES_THE_FIRST.test(readFileSync(file, 'utf8'))).map((file) => file.replace('src/engine/', '')).sort();
  assert.deepEqual(leaning.filter((file) => !FIRST_PLANET_ONLY.includes(file)), [], 'take the planet as an argument, or put this into its recipe');
  assert.deepEqual(FIRST_PLANET_ONLY.filter((file) => !leaning.includes(file)), [], 'these are free of the first planet now: take them off the list');
});

test('the first planet names the places that its seed gives it, and each lies on dry land beside what it is called after', () => {
  const planet = buildPlanet(7);
  const places = Object.entries(planet.recipe.places(7));
  assert.ok(places.length > 0);
  for (const [name, { up, toward }] of places) {
    assert.ok(surfaceRadius(planet, up) > seaRadiusOf(planet), name);
    assert.ok(Math.abs(length(toward) - 1) < 1e-9);
  }
});

test('a meadow is as dense on a planet of any size, and wears the paint and the sunlight its recipe names', () => {
  for (const { shape: { radius } } of [STRANGE, LARGE]) for (const layer of [BLADES, FLOWERS]) {
    assert.ok(Math.abs(layoutOf(layer, radius).cellUv * radius * (Math.PI / 4) - layer.spacing) < 1e-9);
  }
  const plan = { recipe: STRANGE, seed: 3 };
  assert.ok(biomeWgsl(plan).includes('const MEADOW = vec3f(0.31, 0.07, 0.42);'));
  assert.match(grassDrawWgsl(plan, layoutOf(BLADES, STRANGE.shape.radius)), /SUN_COLOR = vec3f\(1\.0*, 0\.70*, 0\.50*\)/);
  assert.match(grassDrawWgsl(plan, layoutOf(BLADES, STRANGE.shape.radius)), /vec3f\(0\.130*, 0\.370*, 0\.930*\)/);
});

test('grass and flowers keep as far above the sea as the recipe says', () => {
  const plan = { recipe: STRANGE, seed: 3 };
  for (const [scatter, layer] of [[grassScatterWgsl, BLADES], [flowerScatterWgsl, FLOWERS]] as const) {
    const [, metres] = /SEA_LEVEL \+ ([\d.]+)\)/.exec(scatter(plan, layoutOf(layer, STRANGE.shape.radius))) ?? [];
    assert.equal(Number(metres), STRANGE.growsOverSea, scatter.name);
  }
});

test('in a clearing no flower grows and the grass stands taller, and a planet without clearings knows of none', () => {
  const clearings = twin('inClearing', () => 1, () => 'fn inClearing(up: vec3f) -> f32 { return 1.0; }');
  const cleared = { recipe: { ...STRANGE, clearings }, seed: 3 };
  const [flowers, blades] = [layoutOf(FLOWERS, STRANGE.shape.radius), layoutOf(BLADES, STRANGE.shape.radius)];
  assert.match(flowerScatterWgsl(cleared, flowers), /\* \(1\.0 - inClearing\(direction\)\)/);
  assert.match(grassScatterWgsl(cleared, blades), /mix\(1\.0, 1\.6\d*, inClearing\(direction\)\)/);
  const plain = { recipe: FIRST_PLANET, seed: 3 };
  assert.doesNotMatch(flowerScatterWgsl(plain, flowers) + grassScatterWgsl(plain, blades), /inClearing/);
});

test('a meadow has shades and grounds of its own only where its recipe names them', () => {
  const plain = biomeWgsl({ recipe: FIRST_PLANET, seed: 3 });
  assert.doesNotMatch(plain, /SEED \+ 47u|under/);
  const [ground] = groundsUnder(STRANGE.shape.radius);
  const own = biomeWgsl({ recipe: { ...STRANGE, meadow: { ...STRANGE.meadow, shades: { metres: 40, finer: 10, deep: [0.5, 0.6, 0.7], light: [1.4, 1.2, 1] } }, grounds: [ground!] }, seed: 3 });
  assert.match(own, /mix\(vec3f\(0\.5, 0\.6, 0\.7\), vec3f\(1\.4, 1\.2, 1\)/);
  assert.match(own, /fn underValley\(/);
  assert.match(own, /underValley\(normalize\(p\)\)/);
});
