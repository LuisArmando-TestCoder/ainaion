import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, hurried, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createWorkbench } from '../src/engine/clock/index.ts';
import { planetGround } from '../src/engine/physics/index.ts';
import { GARDENS, gardenSites, gateOf, BAND_NAMES, BANDS, bandShare, buildPlanet, clearOfGrounds, clearOfTrunk, createForest, FIRST_HOME, FOREST, KINDS, kindFor, nearestMossyWood, PLANET, radiusOnTrunk, ringAround, surfaceRadius, TERRAIN, TREE_KINDS, type Forest, type PlantedTree } from '../src/engine/world/index.ts';

const planet = buildPlanet(7);
const glade = { up: normalize(FIRST_HOME), metres: 12 };
const isClear = clearOfGrounds(planet, [glade]);

function grown(from: Vec3): { readonly forest: Forest; readonly trees: readonly PlantedTree[] } {
  const forest = createForest(planet, isClear);
  hurried(forest.plantAll(from));
  return { forest, trees: forest.plots().flatMap((plot) => plot.trees) };
}

const { forest, trees } = grown(glade.up);
const SEEN_THROUGH_METRES = 90;
const SECONDS_BEFORE_LOOKING = 14;
const PICTURES_PER_SECOND = 60;
const TURNS_A_PICTURE = 30;
const namesOf = (list: readonly PlantedTree[]): readonly string[] => list.map((tree) => JSON.stringify(tree)).sort();

test('the same seed plants the same forest, wherever the being walks first', () => {
  assert.deepEqual(namesOf(grown(scale(glade.up, -1)).trees), namesOf(trees));
});

test('the land beyond a portal gets its trees in the first seconds, while the being still stands far away', () => {
  const beyond = nearestMossyWood(forest, glade.up)!;
  const here = scale(beyond, -1);
  const nearDoor = (list: readonly PlantedTree[]): readonly string[] => namesOf(list.filter(({ up }) => Math.acos(Math.min(1, dot(up, beyond))) * PLANET.radius < SEEN_THROUGH_METRES));
  const young = createForest(planet, isClear);
  const bench = createWorkbench();
  void bench.lay(young.plantAll(here));
  for (let picture = 0; picture < SECONDS_BEFORE_LOOKING * PICTURES_PER_SECOND; picture++) bench.workTurns(TURNS_A_PICTURE);
  assert.ok(young.isWhole());
  const wanted = nearDoor(trees);
  assert.ok(wanted.length > 0);
  assert.deepEqual(nearDoor(young.plots().flatMap((plot) => plot.trees)), wanted);
});

test('a planet is planted a row of trees at a time, nearest first, and is whole only when every plot stands', () => {
  const young = createForest(planet, isClear);
  const from = nearestMossyWood(forest, glade.up)!;
  const work = young.plantAll(from);
  let most = 0;
  for (let turn = 0; turn < 300; turn++) {
    const before = young.plots().length;
    assert.ok(!work.next().done);
    most = Math.max(most, young.plots().length - before);
  }
  assert.equal(most, 1);
  assert.ok(!young.isWhole());
  assert.ok(young.plots().every(({ middle }) => Math.acos(Math.min(1, dot(middle, from))) * PLANET.radius < FOREST.onArrivalMetres + SEEN_THROUGH_METRES));
  hurried(work);
  assert.ok(young.isWhole());
  assert.deepEqual(namesOf(young.plots().flatMap((plot) => plot.trees)), namesOf(trees));
});

test('the meadows hold thousands of trees of every kind and every variant', () => {
  assert.ok(trees.length > 6000, `${trees.length} trees`);
  for (const kind of TREE_KINDS) {
    for (let variant = 0; variant < FOREST.variants; variant++) {
      assert.ok(trees.some((tree) => tree.kind === kind && tree.variant === variant), `${kind} ${variant}`);
    }
  }
});

test('no tree stands in a garden, a ruin, a glade or the sea', () => {
  for (const { up, kind, foot } of trees) {
    assert.ok(isClear(up, KINDS[kind].collar));
    assert.ok(length(foot) > PLANET.radius + TERRAIN.seaLevel);
  }
});

test('every tree is found where it stands, and its trunk is solid there and nowhere else', () => {
  const ground = planetGround(planet, () => [], undefined, forest);
  for (const tree of trees.filter((_, index) => index % 40 === 0)) {
    assert.equal(forest.treeAt(tree.up), tree);
    const bare = surfaceRadius(planet, tree.up);
    assert.equal(ground.under(tree.up).radius, bare + FOREST.trunkTop);
    assert.equal(ground.beneathTrees?.(tree.up).radius, bare);
    const beside = normalize(tree.foot.map((value, axis) => value + tree.ahead[axis]! * (KINDS[tree.kind].collar * tree.size + 0.1)) as unknown as Vec3);
    assert.equal(radiusOnTrunk(forest, beside, bare), bare);
  }
});

test('whoever arrives in a wood lands beside a trunk, never inside one', () => {
  for (const tree of trees.filter((_, index) => index % 40 === 0)) {
    const landed = clearOfTrunk(forest, tree.up);
    assert.equal(radiusOnTrunk(forest, landed, 1), 1);
  }
  const wood = nearestMossyWood(forest, FIRST_HOME);
  assert.ok(wood && radiusOnTrunk(forest, wood, 1) === 1);
});

test('where no wood is thick with leaners, the way to the mossy wood leads to the mossiest one', () => {
  const count = (list: readonly PlantedTree[]): number => list.filter(({ kind }) => kind === 'leaner').length;
  const thin = forest.plots().filter((plot) => count(plot.trees) < FOREST.mossyWoodLeaners);
  const most = Math.max(...thin.map((plot) => count(plot.trees)));
  const found = nearestMossyWood({ plotsFrom: () => thin, treeAt: forest.treeAt }, FIRST_HOME)!;
  const mossiest = thin.filter((plot) => count(plot.trees) === most);
  assert.ok(mossiest.some((plot) => distanceBetween(plot.middle, found) * PLANET.radius < 6));
  assert.equal(nearestMossyWood({ plotsFrom: () => [], treeAt: forest.treeAt }, FIRST_HOME), undefined);
});

test('trunks leave the being room to walk between them', () => {
  for (const plot of forest.plots()) {
    plot.trees.forEach((tree, index) => plot.trees.slice(index + 1).forEach((other) => {
      const gap = distanceBetween(tree.foot, other.foot) - KINDS[tree.kind].collar * tree.size - KINDS[other.kind].collar * other.size;
      assert.ok(gap > 0.5, `${gap.toFixed(2)} m between a ${tree.kind} and a ${other.kind}`);
    }));
  }
});

test('mossy ground grows leaners and dry ground grows wild crowns', () => {
  const commonest = (mossiness: number): string | undefined => {
    const counts = TREE_KINDS.map((kind) => ({ kind, count: Array.from({ length: 200 }, (_, roll) => kindFor(mossiness, (roll + 0.5) / 200)).filter((each) => each === kind).length }));
    return counts.sort((a, b) => b.count - a.count)[0]?.kind;
  };
  assert.equal(commonest(1), 'leaner');
  assert.equal(commonest(0), 'crown');
});

test('a tree is drawn in some band at every distance until the last band ends', () => {
  for (let metres = 0; metres < BANDS.speck.until * 0.8; metres += 0.5) {
    assert.ok(BAND_NAMES.some((band) => bandShare(band, metres) >= 0.5), `${metres} m`);
  }
});

test('no tree stands at the gate of a garden, where whoever comes to see it arrives', () => {
  const wood = createForest(planet, clearOfGrounds(planet));
  for (const site of gardenSites(planet.seed)) {
    const { at } = gateOf(site);
    const spots = [at, ...ringAround(at, 3), ...ringAround(at, GARDENS.gateGladeMetres)];
    for (const spot of spots) {
      const tree = wood.treeAt(spot);
      assert.ok(!tree || Math.acos(Math.min(1, dot(tree.up, at))) * PLANET.radius >= GARDENS.gateGladeMetres, `garden ${site.id}`);
    }
  }
});
