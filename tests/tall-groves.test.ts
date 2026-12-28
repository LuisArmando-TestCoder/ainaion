/** @central The tall groves of Voluna's old forest: whoever walks its paths passes through some of them, oaks rise in them and stay small between them, the woods seen from far keep to the same heights, and the autumn crown has none. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, createWoods, directionIn, GROUND_MAP, WORLD_SEED } from '../src/engine/world/index.ts';
import { countryAt, FOREST_KINDS, GROWN_BODIES, HABITAT, tallestAt, TREES_KEPT, underCrown } from '../src/engine/world/woodland/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const { shape: { radius }, tallGroves, trails, rivers } = planet.recipe;
const woods = createWoods(planet, { isClear: () => true, pathMetres: () => GROUND_MAP.reach });
const inGrove = (up: Vec3): number => tallGroves!.measure(up, WORLD_SEED);
const inOldForest = (up: Vec3): boolean => HABITAT['storybook forest'].inside!(countryAt(up, radius, WORLD_SEED)) > 20 && woods.thickness(up) > 0.9;
const pathSteps = trails!.webOf(WORLD_SEED).loops.flatMap(({ line }) => line).map((at) => directionIn(rivers!.country, at));
const forestSteps = pathSteps.filter(inOldForest);
const everyFew = <Item>(all: readonly Item[], count: number): readonly Item[] => Array.from({ length: count }, (_, index) => all[Math.floor(((index + 0.5) * all.length) / count)]!);

test('whoever walks the paths of the old forest passes through tall groves and through small trees', () => {
  assert.ok(forestSteps.length > 200, `${forestSteps.length} steps in the old forest`);
  const share = forestSteps.filter((up) => inGrove(up) > 0.5).length / forestSteps.length;
  assert.ok(share > 0.2 && share < 0.55, `${(share * 100).toFixed(0)} percent of the paths of the forest lie in groves`);
});

test('oaks rise tall in the groves and stay small between them', () => {
  const plots = new Set(everyFew(forestSteps, 24).flatMap((up) => woods.plotsNear(up, 30)));
  const oaks = [...plots].flatMap((plot) => woods.plotAt(plot, 'standing').plants).filter(({ kind }) => kind === 'oldTree').map(({ up, size }) => ({ tall: size * FOREST_KINDS.oldTree.room.to, grove: inGrove(up) }));
  const [between, within] = [oaks.filter(({ grove }) => grove === 0), oaks.filter(({ grove }) => grove > 0.95)];
  assert.ok(between.length > 40 && within.length > 40, `${between.length} oaks between the groves and ${within.length} in them`);
  assert.ok(Math.max(...between.map(({ tall }) => tall)) <= TREES_KEPT.tallest);
  const risen = within.filter(({ tall }) => tall > TREES_KEPT.tallest).length / within.length;
  assert.ok(risen > 0.5, `only ${(risen * 100).toFixed(0)} percent of the oaks in the groves rise over the rest`);
  for (const { tall, grove } of oaks) assert.ok(tall <= tallestAt(FOREST_KINDS.oldTree, () => grove) + 1e-9);
});

test('an oak seen from far is no taller than its grove lets it be', () => {
  hurried(woods.far.growAround(forestSteps[0]!, () => true));
  const { room } = FOREST_KINDS.oldTree;
  const metresOf = (tall: number): number => (tall / GROWN_BODIES.oldTree!.tall) * room.to;
  const oaks = woods.far.plotsNear(forestSteps[0]!).flatMap((plot) => woods.far.grownAt(plot)?.groves ?? []).filter(({ kind }) => kind === 'oldTree').map(({ up, tall }) => ({ tall: metresOf(tall), grove: inGrove(up) }));
  assert.ok(oaks.some(({ grove }) => grove === 0) && oaks.some(({ tall }) => tall > 1.5 * TREES_KEPT.tallest), `${oaks.length} oaks`);
  for (const { tall, grove } of oaks) assert.ok(tall <= tallestAt(FOREST_KINDS.oldTree, () => grove) + 1e-9, `${tall.toFixed(1)} metres where ${grove.toFixed(2)} of a grove stands`);
});

test('the autumn crown has no tall groves', () => {
  const crown = underCrown(radius);
  const inCrown = pathSteps.filter((up) => crown.measure(up, WORLD_SEED) === 1);
  assert.ok(inCrown.length > 20, `${inCrown.length} steps under the crown`);
  assert.equal(Math.max(...inCrown.map(inGrove)), 0);
});

test('only a kind with a height of its own for groves grows taller in them', () => {
  assert.equal(tallestAt({}, () => 1), Infinity);
  assert.equal(tallestAt(TREES_KEPT, () => 1), TREES_KEPT.tallest);
});
