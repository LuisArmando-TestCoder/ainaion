/** @central Holds that the rules of every biome agree with one another, and that what is really sown keeps them: the trees, the stones, the trees that hang on them and the sand pillars of the first planet, the garden round the tree of light, the towns of Voluna, the moss of the temple and the cushions of the blue caves. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIOME_RULES } from '../src/engine/world/biome-rules.ts';
import { FIRST_HOME } from '../src/engine/world/sky.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import { clearOfGrounds, createForest, MEADOW_WOOD } from '../src/engine/world/forest.ts';
import { biomeAt } from '../src/engine/world/biome.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { collisionsIn, type Placed, problemsOf } from '../src/engine/world/placement-rules.ts';
import { createRocks, STONE_FIELDS } from '../src/engine/world/rocks.ts';
import { bladeDirection, layoutOf, ownsBlade } from '../src/engine/world/grass-field.ts';
import { HANGING_WOOD, hangingWoods } from '../src/engine/world/hanging-wood.ts';
import { distanceBetween, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { inPillarField, LANDMARK_GROUND, LANDMARKS, PILLAR_SAND, PILLARS } from '../src/engine/world/sand-landmarks.ts';
import { caveCushionReach, CAVE_BED, CAVE_WALLS_AND_ROOFS, growCaveLife } from '../src/engine/world/cave/cave-life.ts';
import { layCaveFloorPatiently, planCave, shapeCave, templeOn, WORLD_SEED } from '../src/engine/world/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { sownBeds } from '../src/engine/mesh/sanctuary/beds.ts';
import { SANCTUARY_BEDS } from '../src/engine/world/sanctuary-beds.ts';
import { floraPaintOf } from '../src/engine/world/sanctuary-paint.ts';
import { sanctuariesOf } from '../src/engine/world/sanctuary-site.ts';
import { mossTufts } from '../src/engine/mesh/temple-moss.ts';
import { TEMPLE_FLOOR } from '../src/engine/world/temple-flowers.ts';
import { snowPlantsOf } from '../src/engine/world/snow-clear.ts';
import { SNOW_THICKET } from '../src/engine/world/snow-flora.ts';
import { GARDEN_GROUND } from '../src/engine/world/garden-objects.ts';
import { gardenSites } from '../src/engine/world/garden-sites.ts';
import { furnitureOf } from './support/garden-furniture.ts';
import { TOWN_GREEN } from '../src/engine/world/towns.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';
import { crystals, LIGHT_GARDEN, lotuses } from '../src/engine/world/roots/light-tree.ts';

const DRY = { slope: 0, wet: 0, light: 1 } as const;
const HUNG_MAY_SINK = 0.5;
const FACES = 6;
const FEWEST_GATES = 3;

test('the rules of no biome contradict each other', () => {
  assert.deepEqual(problemsOf(BIOME_RULES), []);
});

test('the trees and the stones of the first planet stand by their rules', () => {
  const planet = buildPlanet(20261219);
  const isClear = clearOfGrounds(planet);
  const wood = createForest(planet, isClear);
  wood.plantFrom(FIRST_HOME, 300);
  for (const { trees } of wood.plots()) {
    assert.deepEqual(collisionsIn(MEADOW_WOOD, trees.map(({ kind, foot, size }): Placed => ({ kind, spot: foot, ground: DRY, size }))), []);
  }
  const rocks = createRocks(planet, isClear);
  const stones = rocks.all.map(({ foot, reach }): Placed => ({ kind: 'stone', spot: foot, ground: DRY, size: reach }));
  assert.deepEqual(collisionsIn(STONE_FIELDS, stones), []);
  const hung = hangingWoods(rocks);
  assert.ok(hung.length > 0);
  for (const { trees } of hung) {
    const closest = trees.flatMap(({ foot }, index) => trees.slice(index + 1).map((other) => distanceBetween(foot, other.foot)));
    assert.ok(Math.min(...closest) >= HANGING_WOOD.elements['hung tree']!.room.spread * 2 - HUNG_MAY_SINK);
  }
});

test('the lotuses and the crystals round the tree of light stand by their rules', () => {
  const garden = [
    ...lotuses().map(({ at }): Placed => ({ kind: 'lotus', spot: at, ground: { ...DRY, wet: 1 }, size: 1 })),
    ...crystals().map(({ foot }): Placed => ({ kind: 'crystal', spot: foot, ground: DRY, size: 1 })),
  ];
  assert.deepEqual(collisionsIn(LIGHT_GARDEN, garden), []);
});

test('no pillar of the sand, broken or whole, lies on another', () => {
  const seed = 20261219;
  const planet = buildPlanet(seed);
  const { radius } = PLANET;
  const isSandAt = (up: Vec3): boolean => biomeAt(scale(up, surfaceRadius(planet, up)), up, seed).sand >= LANDMARK_GROUND.sandAtLeast;
  const layout = layoutOf(LANDMARKS, radius);
  const cells = Array.from({ length: Math.floor(2 / layout.cellUv / PILLARS.gridCells) }, (_, index) => index * PILLARS.gridCells);
  const pillars = Array.from({ length: FACES }, (_, face) => face).flatMap((face) => cells.flatMap((x) => cells.flatMap((y): readonly Placed[] => {
    const up = bladeDirection(face, x, y, 0.5, 0.5, layout) as Vec3;
    return ownsBlade(face, up) && inPillarField(up, seed) && isSandAt(up) ? [{ kind: 'sand pillar', spot: scale(up, radius), ground: DRY, size: 1 }] : [];
  })));
  assert.ok(pillars.length > 0);
  assert.deepEqual(collisionsIn(PILLAR_SAND, pillars), []);
});

test('the houses of a town stand by the rules of its green', () => {
  for (const { houses } of VOLUNA_OF_THE_WORLD.towns!.townsOf(WORLD_SEED)) {
    const placed = houses.map(({ at: [x, z], long, wide }): Placed => ({ kind: 'house', spot: [x, 0, z], ground: DRY, size: Math.hypot(long, wide) }));
    assert.deepEqual(collisionsIn(TOWN_GREEN, placed), []);
  }
});

test('no two cushions of moss sink into each other, in the temple or in the blue caves', () => {
  const temple = templeOn(buildPlanet(WORLD_SEED))!;
  const tufts = mossTufts(temple).map(({ at }): Placed => ({ kind: 'moss cushion', spot: at, ground: DRY, size: 1 }));
  assert.ok(tufts.length > 0);
  assert.deepEqual(collisionsIn(TEMPLE_FLOOR, tufts), []);
  const shape = shapeCave(planCave());
  const { plants } = growCaveLife(shape, hurried(layCaveFloorPatiently(shape)));
  const cushions = plants.filter(({ kind, on }) => kind === 'cushion' && on === 'floor');
  assert.ok(cushions.length > 0);
  assert.deepEqual(collisionsIn(CAVE_BED, cushions.map(({ at: [x, , z], size }): Placed => ({ kind: 'cushion', spot: [x, 0, z], ground: DRY, size: caveCushionReach(size) }))), []);
});

test('no plant or point of stone in the caves stands in the foot of another, and hardly any had to go', () => {
  const shape = shapeCave(planCave());
  const { plants } = growCaveLife(shape, hurried(layCaveFloorPatiently(shape)));
  const grown = plants.filter(({ kind }) => kind in CAVE_WALLS_AND_ROOFS.elements);
  assert.ok(grown.length > 3200, `${grown.length} plants`);
  assert.deepEqual(collisionsIn(CAVE_WALLS_AND_ROOFS, grown.map(({ kind, at, size }): Placed => ({ kind, spot: at, ground: DRY, size }))), []);
});

test('every gate of a garden is set once, and no lamp, bench or fence stands in its pillars or in another', () => {
  const gardens = gardenSites(WORLD_SEED).map((site) => furnitureOf(site, WORLD_SEED));
  for (const furniture of gardens) {
    assert.deepEqual(collisionsIn(GARDEN_GROUND, furniture), []);
    assert.ok(furniture.filter(({ kind }) => kind === 'gate pillar').length >= 2 * FEWEST_GATES);
  }
  const count = (kind: string): number => gardens.flat().filter((each) => each.kind === kind).length;
  assert.ok(count('lamp post') > 20 * gardens.length, `${count('lamp post')} lamps`);
});

test('no bush and no fern in the beds of a sanctuary stands in the foot of another plant', () => {
  for (const { plan, biome } of sanctuariesOf(WORLD_SEED)) {
    const beds = sownBeds(plan, floraPaintOf(biome));
    assert.ok(beds.length > 500, `${beds.length} plants`);
    assert.deepEqual(collisionsIn(SANCTUARY_BEDS, beds.map(({ plant, root }): Placed => ({ kind: plant, spot: root, ground: DRY, size: 1 }))), []);
  }
});

test('no trunk of the open snow stands in another trunk or bush', () => {
  const plantAt = snowPlantsOf(WORLD_SEED);
  const cells = Array.from({ length: 240 }, (_, index) => index + 100);
  const plants = cells.flatMap((x) => cells.flatMap((y) => plantAt(x, y, 2) ?? [])).map(({ kind, at, size }): Placed => ({ kind, spot: at, ground: DRY, size }));
  assert.ok(plants.length > 1000);
  assert.deepEqual(collisionsIn(SNOW_THICKET, plants), []);
});
