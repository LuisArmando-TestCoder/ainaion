import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anyPerpendicular, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { WOOD_KINDS, WOOD_MODELS, woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { createWoodLists, leavesShown, WOOD_SEEN } from '../src/engine/gpu/wood-lists.ts';
import { WOOD_CAST } from '../src/engine/gpu/wood-pass.ts';
import { SOLID_FLOATS } from '../src/engine/mesh/woodland/parts.ts';
import { apartIn } from '../src/engine/world/placement-rules.ts';
import { apartBy } from '../src/engine/world/plant-spacing.ts';
import { buildPlanet, createWoods, FIRST_PLANET, STORYBOOK_BIOMES, twin, WOODS, WORLD_SEED } from '../src/engine/world/index.ts';
import { countryAt, HABITAT, type WoodName } from '../src/engine/world/woodland/habitats.ts';

const FAR = 4;
const { radius } = FIRST_PLANET.shape;
const planet = buildPlanet(WORLD_SEED, { ...FIRST_PLANET, biomes: STORYBOOK_BIOMES });
const grown = () => createWoods(planet, { isClear: () => true, pathMetres: () => FAR });
const woods = grown();
const spots = Array.from({ length: 3000 }, (_, index): Vec3 => {
  const height = 1 - (2 * (index + 0.5)) / 3000;
  const flat = Math.sqrt(1 - height * height);
  return [flat * Math.cos(index * 2.399963), height, flat * Math.sin(index * 2.399963)];
});
const wooded = (['storybook forest', 'golden valley', 'misty coast'] as const).map((wood) => {
  const depth = (up: Vec3): number => HABITAT[wood].inside!(countryAt(up, radius, planet.seed)) + (woods.thickness(up) > 0.95 ? 1000 : 0);
  return { wood, up: spots.reduce((best, up) => (depth(up) > depth(best) ? up : best)) };
});
const deepest = wooded[0]!.up;
const standingAround = (up: Vec3, metres: number, from = woods) => from.plotsNear(up, metres).flatMap((plot) => from.plotAt(plot, 'standing').plants);
const onBall = ({ up }: { readonly up: Vec3 }): Vec3 => scale(up, radius);

test('nothing that stands in the woods collides, not even across the line between two plots', () => {
  for (const { wood, up } of wooded) {
    const plants = standingAround(up, 50);
    assert.ok(plants.length > 20, `${wood} has ${plants.length}`);
    plants.forEach((one, index) => plants.slice(index + 1).filter((other) => other.wood === one.wood).forEach((other) => {
      const least = apartIn(STORYBOOK_BIOMES[one.wood as WoodName])(one, other);
      assert.ok(apartBy(onBall(one), onBall(other)) >= least - 1e-6, `${one.kind} and ${other.kind} in ${wood}`);
    }));
  }
});

test('what grows low keeps clear of the trunks and stones, and has the host it needs', () => {
  const standing = standingAround(deepest, 60);
  const low = woods.plotsNear(deepest, 10).flatMap((plot) => woods.plotAt(plot, 'low').plants);
  assert.ok(low.length > 100, `${low.length} low plants`);
  low.forEach((one) => {
    const { elements } = STORYBOOK_BIOMES[one.wood];
    const { needs } = (elements as Readonly<Record<string, { readonly needs?: { readonly kind: string; readonly within: number } }>>)[one.kind]!;
    const neighbours = standing.filter((other) => other.wood === one.wood);
    neighbours.forEach((other) => assert.ok(apartBy(onBall(one), onBall(other)) >= apartIn(STORYBOOK_BIOMES[one.wood])(one, other) - 1e-6, `${one.kind} in ${other.kind}`));
    if (needs) assert.ok(neighbours.some((other) => other.kind === needs.kind && apartBy(onBall(one), onBall(other)) <= needs.within + 1e-6), `${one.kind} without ${needs.kind}`);
  });
});

test('the woods are the same in whatever order they are sown', () => {
  const plots = woods.plotsNear(deepest, 40);
  const other = grown();
  other.plotsNear(deepest, 40);
  [...plots].reverse().forEach((plot) => assert.deepEqual(other.plotAt(plot, 'standing'), woods.plotAt(plot, 'standing')));
});

test('no crown reaches into the crown beside it', () => {
  const trees = standingAround(deepest, 60).filter(({ crown }) => crown);
  assert.ok(trees.length > 8, `${trees.length} old trees`);
  const towards = (tree: (typeof trees)[number], other: (typeof trees)[number]): number => {
    const east = anyPerpendicular(tree.up);
    const away = [0, 1, 2].map((axis) => onBall(other)[axis]! - onBall(tree)[axis]!);
    const north = [tree.up[1] * east[2] - tree.up[2] * east[1], tree.up[2] * east[0] - tree.up[0] * east[2], tree.up[0] * east[1] - tree.up[1] * east[0]];
    const along = (axis: ArrayLike<number>): number => away[0]! * axis[0]! + away[1]! * axis[1]! + away[2]! * axis[2]!;
    const sector = Math.round(((Math.atan2(along(north), along(east)) / (2 * Math.PI) + 1) % 1) * tree.crown!.length) % tree.crown!.length;
    return tree.crown![sector]! * tree.size;
  };
  trees.forEach((tree, index) => trees.slice(index + 1).forEach((other) => {
    const apart = apartBy(onBall(tree), onBall(other));
    assert.ok(towards(tree, other) + towards(other, tree) <= apart, `${towards(tree, other)} + ${towards(other, tree)} over ${apart}`);
  }));
});

test('a clearing keeps every plant out, from its middle to where the wood begins, and costs less to sow', () => {
  const reach = 30 / radius;
  const clearings = twin('inClearing', (up: Vec3) => Number(distanceBetween(up, deepest) < reach), () => '');
  const opened = createWoods(buildPlanet(WORLD_SEED, { ...planet.recipe, clearings }), { isClear: () => true, pathMetres: () => FAR });
  const near = (from: typeof woods) => (['standing', 'low'] as const).flatMap((storey) => from.plotsNear(deepest, 20).flatMap((plot) => from.plotAt(plot, storey).plants)).filter(({ up }) => distanceBetween(up, deepest) < reach * 0.8);
  assert.ok(near(woods).length > 20);
  assert.equal(near(opened).length, 0);
  assert.equal(opened.thickness(deepest), 0);
});

test('a planet without biomes has no woods and does no work for them', () => {
  const bare = createWoods(buildPlanet(WORLD_SEED), { isClear: () => true, pathMetres: () => FAR });
  assert.deepEqual(bare.names, []);
  assert.equal(bare.growthWanted([0, 1, 0]), undefined);
  assert.equal(bare.thickness([0, 1, 0]), 0);
});

test('nothing that stands in the woods stands on a trail', () => {
  const standing = wooded.flatMap(({ up }) => standingAround(up, 60)).filter(({ kind }) => kind !== 'wetStone');
  assert.ok(standing.length > 60, `${standing.length} plants`);
  standing.forEach(({ kind, up }) => assert.ok(woods.trailMetres(up) > 0.8, `${kind} stands ${woods.trailMetres(up).toFixed(2)} m from the middle of a trail`));
});

test('trunks are solid and the ground beside them is not', () => {
  const tree = standingAround(deepest, 40).find(({ kind }) => kind === 'oldTree')!;
  assert.ok(woods.topAt(tree.up) > Math.hypot(...tree.foot) + 5);
  assert.equal(woods.topAt(normalize(scale(deepest, -1))), Number.NEGATIVE_INFINITY);
});

const { models } = hurried(woodModelsPatiently());

test('every plant that the woods sow has a body', () => {
  assert.equal(models.length, WOOD_KINDS.length * WOOD_MODELS.variants);
  Object.values(HABITAT).flatMap(({ sown }) => Object.keys(sown)).forEach((kind) => assert.ok((WOOD_KINDS as readonly string[]).includes(kind), kind));
});

test('a lens draws every plant it may see once, with fewer leaves the farther it stands', () => {
  const plots = woods.plotsNear(deepest, 60).map((plot) => woods.plotAt(plot, 'standing'));
  const lists = createWoodLists();
  const eye = scale(deepest, radius + 30);
  const runs = lists.sort(plots, [], { eye, planes: [], detail: 1 }, models);
  assert.equal(runs.reduce((sum, { count }) => sum + count, 0), lists.count());
  assert.ok(lists.count() <= plots.reduce((sum, { plants }) => sum + plants.length, 0));
  assert.ok(lists.count() > 20);
  runs.forEach(({ model, leaves }) => assert.ok(leaves <= model.leaves));
  assert.ok(leavesShown(WOOD_SEEN.wholeWithin, 1, 1) === 1 && leavesShown(40, 1, 1) < 0.2 && leavesShown(40, 1, 1) > leavesShown(80, 1, 1));
  assert.ok(distanceBetween(eye, plots[0]!.middle) < WOODS.reach.standing);
});

test('a trunk seen from afar or by the sun is far lighter and keeps its height', () => {
  const { models: bodies, corners, triangles } = hurried(woodModelsPatiently());
  const { firstIndex, indices, coarseIndices, firstCorner } = bodies[WOOD_KINDS.indexOf('oldTree') * WOOD_MODELS.variants]!;
  const top = (from: number, count: number): number => triangles.subarray(from, from + count).reduce((most, corner) => Math.max(most, corners[(firstCorner + corner) * SOLID_FLOATS + 1]!), 0);
  assert.ok(coarseIndices * 8 < indices, `${coarseIndices / 3} of ${indices / 3} triangles`);
  assert.ok(Math.abs(top(firstIndex, indices) - top(firstIndex + indices, coarseIndices)) < 0.2);
});

test('standing in the deepest forest asks for few enough triangles', () => {
  const MOST = { seen: 1_100_000, closeShade: 420_000 };
  const lists = createWoodLists();
  const eye = scale(deepest, Math.hypot(...standingAround(deepest, 20)[0]!.foot) + 2);
  const plots = (storey: 'standing' | 'low', metres: number) => woods.plotsNear(deepest, metres).map((plot) => woods.plotAt(plot, storey));
  const asked = (lens: { readonly detail: number; readonly isCasting?: boolean }, standing: number, low: number): number =>
    lists.sort(plots('standing', standing), plots('low', low), { eye, planes: [], ...lens }, models).reduce((sum, { model, count, leaves, isCoarse }) => sum + count * (leaves * (isCoarse ? 2 : 4) + (isCoarse ? model.coarseIndices : model.indices) / 3), 0);
  const [seen, closeShade] = [asked({ detail: 1 }, 100, WOODS.reach.low), asked({ detail: WOOD_CAST.details[0], isCasting: true }, 68, WOOD_CAST.low)];
  assert.ok(seen < MOST.seen, `${seen} triangles all around`);
  assert.ok(closeShade < MOST.closeShade, `${closeShade} triangles in the close shade`);
});

test('the woods grow on only after the walker has gone some way, and give up work that is no longer wanted', () => {
  const growing = grown();
  const work = growing.growthWanted(deepest)!;
  assert.equal(growing.growthWanted(deepest), undefined);
  work.next();
  assert.ok(growing.growthWanted(wooded[1]!.up));
  let steps = 0;
  while (!work.next().done) steps += 1;
  assert.ok(steps < 20000, `${steps} steps`);
});
