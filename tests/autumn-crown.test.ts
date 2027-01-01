/** @central Holds the autumn crown to what it is: a wood that takes the place of the forest and of its neighbours along their border and nowhere else, a band one can cross, with both of its colours, its undergrowth and its fallen leaves, and with leaves in the air only where its oaks stand. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEAF_FALL, leafFallWgsl } from '../src/engine/gpu/shaders/leaf-fall.wgsl.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { BLAZES } from '../src/engine/mesh/woodland/autumn-oaks.ts';
import { buildPlanet, createWoods, WORLD_SEED } from '../src/engine/world/index.ts';
import { AUTUMN_CROWN, BUSHES, HABITAT, underCrown, WOOD_GROUNDS } from '../src/engine/world/woodland/index.ts';
import { countryAt } from '../src/engine/world/woodland/habitats.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const { radius } = planet.recipe.shape;
const woods = createWoods(planet, { isClear: () => true, pathMetres: () => 4 });
const SPOTS = 12000;
const around = Array.from({ length: SPOTS }, (_, index): Vec3 => {
  const y = 1 - (2 * index + 1) / SPOTS;
  const wide = Math.sqrt(1 - y * y);
  return [wide * Math.cos(index * 2.399963), y, wide * Math.sin(index * 2.399963)];
});
const lands = around.map((up) => ({ up, country: countryAt(up, radius, planet.seed) }));
const inCrown = lands.filter(({ country }) => country.toCrown > 0);
const grown = inCrown.filter(({ up, country }) => country.toCrown > 25 && woods.thickness(up) > 0.9).slice(0, 40);
const plantsBy = (up: Vec3, metres: number) => (['standing', 'low'] as const).flatMap((storey) => woods.plotsNear(up, metres).flatMap((plot) => woods.plotAt(plot, storey).plants)).filter((plant) => distanceBetween(plant.up, up) * radius < metres);

test('the crown lies along the border of the old forest, and takes a part of the land and never most of it', () => {
  for (const { country } of inCrown) assert.ok(Math.abs(country.toForest) < AUTUMN_CROWN.half);
  const share = inCrown.length / lands.length;
  assert.ok(share > 0.12 && share < 0.34, `${share.toFixed(2)} of the land`);
  assert.ok(inCrown.some(({ country }) => country.toForest > 0) && inCrown.some(({ country }) => country.toForest < 0));
});

test('where the crown stands no other wood does', () => {
  for (const { country } of inCrown) for (const [name, { inside }] of Object.entries(HABITAT)) {
    if (inside && name !== 'autumn crown') assert.ok(inside(country) < 0, `${name} grows into the crown`);
  }
});

test('deep in the crown grow oaks of both colours over fallen leaves, and no flowering thicket', () => {
  assert.ok(grown.length >= 12, `${grown.length} places`);
  const kinds = grown.map(({ up }) => plantsBy(up, 12).map(({ kind }) => kind as string));
  const placesWith = (kind: string): number => kinds.filter((here) => here.includes(kind)).length;
  assert.ok(placesWith('crimsonOak') > grown.length * 0.25 && placesWith('amberOak') > grown.length * 0.15, `${placesWith('crimsonOak')} crimson and ${placesWith('amberOak')} amber of ${grown.length}`);
  assert.ok(placesWith('litter') > grown.length * 0.9);
  const strangers = kinds.flat().filter((kind) => kind in BUSHES).length;
  assert.ok(strangers < kinds.flat().length * 0.01, `${strangers} bushes of the thickets`);
});

test('leaves fall under the crown and not over the other woods', () => {
  const { where } = planet.recipe.leafFall!;
  for (const { up, country } of lands) if (country.toCrown < -WOOD_GROUNDS.fades) assert.equal(where.measure(up, planet.seed), 0);
  assert.ok(grown.every(({ up }) => where.measure(up, planet.seed) > 0.5));
  assert.ok(inCrown.some(({ up }) => underCrown(radius).measure(up, planet.seed) > 0.99));
});

test('the crimson oaks are red, the amber ones golden, and neither is green', () => {
  for (const [red, green, blue] of BLAZES.crimson.flat()) assert.ok(red > 5 * green && green >= blue * 0.8);
  for (const [red, green, blue] of BLAZES.amber.flat()) assert.ok(red > 1.5 * green && green > 3 * blue);
});

test('no leaf falls where the lens is high above the crowns that shed it', () => {
  const { thins, ends } = LEAF_FALL.above;
  assert.ok(thins < ends && ends < 100);
  assert.match(leafFallWgsl(planet)!, /let share = .*length\(lens\) - PLANET_RADIUS - terrainHeight\(up\)/);
});

test('a falling leaf wears the skin of a leaf', () => {
  const code = leafFallWgsl(planet)!;
  assert.match(code, /let skin = livingLeaf\(/);
  assert.match(code, /wornPaint\(skin, /);
});
