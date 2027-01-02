import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { add, anyPerpendicular, cross, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createWorkbench } from '../src/engine/clock/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { HOVER } from '../src/engine/physics/hover-ride.ts';
import { WOOD_KINDS, WOOD_MODELS, woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { LEAF_POINTS } from '../src/engine/gpu/shaders/leaf-outline.wgsl.ts';
import { createWoodLists, leavesShown, WOOD_SEEN } from '../src/engine/gpu/wood-lists.ts';
import { WOOD_INSTANCE_FLOATS } from '../src/engine/gpu/shaders/wood-plants.wgsl.ts';
import { WOOD_CAST } from '../src/engine/gpu/wood-pass.ts';
import { SOLID_FLOATS } from '../src/engine/mesh/woodland/parts.ts';
import { apartIn } from '../src/engine/world/placement-rules.ts';
import { PLANT_BENDING, softerBy, stemOf } from '../src/engine/world/plant-bending.ts';
import { apartBy, roomGrown } from '../src/engine/world/plant-spacing.ts';
import { buildPlanet, createWoods, FIRST_PLANET, type PlotAsk, RIFT_FRAME, STORYBOOK_BIOMES, twin, volunaAt, type WoodPlot, WOODS, WORLD_SEED } from '../src/engine/world/index.ts';
import { FOREST_KINDS, TREES_KEPT } from '../src/engine/world/woodland/biomes.ts';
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

test('no crown reaches into the crown beside it, though a young tree may stand wholly under an old one', () => {
  const trees = standingAround(deepest, 60).filter(({ crown }) => crown);
  assert.ok(trees.length > 8, `${trees.length} old trees`);
  const towards = (tree: (typeof trees)[number], other: (typeof trees)[number]): number => {
    const east = anyPerpendicular(tree.up);
    const away = [0, 1, 2].map((axis) => onBall(other)[axis]! - onBall(tree)[axis]!);
    const north = [tree.up[1] * east[2] - tree.up[2] * east[1], tree.up[2] * east[0] - tree.up[0] * east[2], tree.up[0] * east[1] - tree.up[1] * east[0]];
    const along = (axis: ArrayLike<number>): number => away[0]! * axis[0]! + away[1]! * axis[1]! + away[2]! * axis[2]!;
    const sector = Math.round(((Math.atan2(along(north), along(east)) / (2 * Math.PI) + 1) % 1) * tree.crown!.length) % tree.crown!.length;
    return tree.crown![sector]! * tree.wide;
  };
  const { from, to } = FOREST_KINDS.oldTree.room;
  const meets = (tree: (typeof trees)[number], other: (typeof trees)[number]): boolean => tree.size * from < other.size * to && other.size * from < tree.size * to;
  trees.forEach((tree, index) => trees.slice(index + 1).filter((other) => meets(tree, other)).forEach((other) => {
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
  assert.ok(woods.trunkAt(tree.up));
  assert.equal(woods.trunkAt(normalize(scale(deepest, -1))), undefined);
});

test('the trunk found in its small square is the one a look at every plot finds', () => {
  const spots = standingAround(deepest, 30).slice(0, 40).flatMap(({ up }) => [0, 0.4, 1, 2.1].map((metres) => normalize(add(scale(up, radius), scale(anyPerpendicular(up), metres)))));
  assert.ok(spots.some((spot) => woods.trunkAt(spot)));
  spots.forEach((spot) => assert.equal(woods.trunkAt(spot) === undefined, woods.trunkWithin(spot, 0) === undefined));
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

test('a mirror asks for less than a third of the points of the picture, of the same plants', () => {
  const plots = woods.plotsNear(deepest, 60).map((plot) => woods.plotAt(plot, 'standing'));
  const lists = createWoodLists();
  const lens = { eye: scale(deepest, radius + 3), planes: [], detail: 1 };
  const pointsIn = (isMirrored: boolean): number => lists.sort(plots, [], { ...lens, isMirrored }, models).reduce((sum, { count, leaves, leafShape }) => sum + count * leaves * LEAF_POINTS[leafShape], 0);
  const whole = pointsIn(false);
  const plants = lists.count();
  assert.ok(pointsIn(true) < whole / 3);
  assert.equal(lists.count(), plants);
});

test('the nearest plants are drawn first, so what they hide is never painted', () => {
  const plots = woods.plotsNear(deepest, 60).map((plot) => woods.plotAt(plot, 'standing'));
  const lists = createWoodLists();
  const eye = scale(deepest, radius + 30);
  const runs = lists.sort(plots, [], { eye, planes: [], detail: 1 }, models);
  const rows = lists.plants();
  const metresOf = (plant: number): number => distanceBetween([rows[plant * WOOD_INSTANCE_FLOATS]!, rows[plant * WOOD_INSTANCE_FLOATS + 1]!, rows[plant * WOOD_INSTANCE_FLOATS + 2]!], eye);
  const isNearestFirst = (metres: readonly number[]): boolean => metres.every((here, index) => index === 0 || here >= metres[index - 1]! - 0.01);
  assert.ok(isNearestFirst(runs.map(({ first }) => metresOf(first))));
  runs.forEach(({ first, count }) => assert.ok(isNearestFirst(Array.from({ length: count }, (_, index) => metresOf(first + index)))));
});

test('the leaves are painted before the trunks, and the woods before the land they hide', async () => {
  const [pipeline, pass] = await Promise.all(['view-pipeline', 'wood-pass'].map((name) => readFile(new URL(`../src/engine/gpu/${name}.ts`, import.meta.url), 'utf8')));
  assert.ok(pipeline!.indexOf('beyondWoods.draw(') > 0 && pipeline!.indexOf('beyondWoods.draw(') < pipeline!.indexOf('beyondRoots.draw('));
  assert.ok(pass!.indexOf('pass.setPipeline(pipelines.leaf') > 0 && pass!.indexOf('pass.setPipeline(pipelines.leaf') < pass!.indexOf('pass.setPipeline(pipelines.solid)'));
});

test('a trunk seen from afar or by the sun is far lighter and keeps its height', () => {
  const { models: bodies, corners, triangles } = hurried(woodModelsPatiently());
  const { firstIndex, indices, coarseIndices, firstCorner } = bodies[WOOD_KINDS.indexOf('oldTree') * WOOD_MODELS.variants]!;
  const top = (from: number, count: number): number => triangles.subarray(from, from + count).reduce((most, corner) => Math.max(most, corners[(firstCorner + corner) * SOLID_FLOATS + 1]!), 0);
  assert.ok(coarseIndices * 8 < indices, `${coarseIndices / 3} of ${indices / 3} triangles`);
  assert.ok(Math.abs(top(firstIndex, indices) - top(firstIndex + indices, coarseIndices)) < 0.2);
  const rock = bodies[WOOD_KINDS.indexOf('wetStone') * WOOD_MODELS.variants]!;
  assert.ok(rock.coarseIndices * 4 <= rock.indices);
});

test('standing in the deepest forest asks for few enough triangles', () => {
  const MOST = { seen: 1_100_000, closeShade: 420_000 };
  const lists = createWoodLists();
  const eye = scale(deepest, Math.hypot(...standingAround(deepest, 20)[0]!.foot) + 2);
  const plots = (storey: 'standing' | 'low', metres: number) => woods.plotsNear(deepest, metres).map((plot) => woods.plotAt(plot, storey));
  const asked = (lens: { readonly detail: number; readonly isCasting?: boolean }, standing: number, low: number): number =>
    lists.sort(plots('standing', standing), plots('low', low), { eye, planes: [], ...lens }, models).reduce((sum, { count, leaves, leafShape, solid }) => sum + count * (leaves * (LEAF_POINTS[leafShape] / 3) + solid.indices / 3), 0);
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

const missingNear = (from: typeof woods, up: Vec3, reach: Readonly<Record<'standing' | 'low', number>>): number =>
  (['standing', 'low'] as const).flatMap((storey) => from.plotsNear(up, reach[storey]).filter((plot) => !from.grownAt(plot, storey))).length;

test('no step that asks the woods to grow grows anything itself, not even after a jump', () => {
  const arriving = grown();
  for (const { up } of wooded) {
    const before = missingNear(arriving, up, WOODS.readyWithin);
    assert.ok(arriving.growthWanted(up));
    assert.ok(arriving.isBehind());
    assert.equal(missingNear(arriving, up, WOODS.readyWithin), before);
  }
});

test('whoever arrives in the woods finds the trees around already standing', () => {
  const awaited = grown();
  assert.ok(!awaited.isReady(deepest));
  const elsewhere = awaited.growthWanted(wooded[1]!.up)!;
  const coming = awaited.growBefore(deepest);
  assert.ok(elsewhere.next().done, 'what was grown elsewhere makes way');
  hurried(coming);
  assert.ok(awaited.isReady(deepest));
  assert.equal(missingNear(awaited, deepest, WOODS.readyWithin), 0);
  const work = awaited.growthWanted(deepest)!;
  while (awaited.isBehind()) assert.ok(!work.next().done);
});

const RIDE = { metres: 120, perSecond: 60, turns: 16 } as const;
const between = (from: Vec3, metres: number): Vec3 => normalize(add(from, scale(anyPerpendicular(from), metres / radius)));

test('at the top speed of the board everything near stands before the rider comes, with a few turns of work for each picture', () => {
  const riding = grown();
  hurried(riding.growAhead(deepest));
  const bench = createWorkbench();
  const speed = HOVER.paces.top;
  for (let picture = 1; (picture * speed) / RIDE.perSecond < RIDE.metres; picture++) {
    const seconds = picture / RIDE.perSecond;
    const up = between(deepest, speed * seconds);
    const work = riding.growthWanted(up, seconds);
    if (work) void bench.lay(work, 'now');
    bench.workTurns(RIDE.turns);
    if (picture % RIDE.perSecond === 0) assert.equal(missingNear(riding, up, WOODS.besideWithin), 0, `${Math.round(speed * seconds)} m`);
  }
});

test('woods that were grown ahead are whole on arrival', () => {
  const ahead = grown();
  hurried(ahead.growAhead(deepest));
  assert.equal(missingNear(ahead, deepest, WOODS.reach), 0);
});

const RIDDEN_BESIDE = { metres: 200, turns: 8, threadSeconds: 0.012 } as const;

function threadBeside() {
  const grower = grown();
  const asked: (() => void)[] = [];
  let owed = 0;
  return {
    askBeside: ({ up, storey }: PlotAsk) => new Promise<WoodPlot>((resolve) => asked.push(() => resolve(grower.plotAt(grower.plotUnder(up), storey)))),
    workFor: (seconds: number): void => {
      owed = asked.length > 0 ? owed + seconds : 0;
      while (asked.length > 0 && owed > 0) {
        asked.shift()!();
        owed -= RIDDEN_BESIDE.threadSeconds;
      }
    },
  };
}

for (const perSecond of [15, 60]) test(`with a thread beside it a wood keeps ahead of the fastest rider at ${perSecond} pictures a second`, async () => {
  const thread = threadBeside();
  const riding = createWoods(planet, { isClear: () => true, pathMetres: () => FAR, askBeside: thread.askBeside });
  const bench = createWorkbench();
  let isReadyThere = false;
  void bench.lay(riding.growBefore(deepest), 'now').then(() => {
    isReadyThere = true;
  });
  const picture = async (): Promise<void> => {
    bench.workTurns(RIDDEN_BESIDE.turns);
    thread.workFor(1 / perSecond);
    await new Promise((resolve) => { setImmediate(resolve); });
  };
  while (!isReadyThere) await picture();
  assert.equal(missingNear(riding, deepest, WOODS.readyWithin), 0);
  const speed = HOVER.paces.top;
  for (let count = 1; (count * speed) / perSecond < RIDDEN_BESIDE.metres; count++) {
    const seconds = count / perSecond;
    const up = between(deepest, speed * seconds);
    const work = riding.growthWanted(up, seconds);
    if (work) void bench.lay(work, 'now');
    await picture();
    if (seconds > 1) assert.equal(missingNear(riding, up, WOODS.readyWithin), 0, `${Math.round(speed * seconds)} m`);
  }
});

test('a wood whose thread is refused grows by itself, and is the same wood', async () => {
  const alone = createWoods(planet, { isClear: () => true, pathMetres: () => FAR, askBeside: () => Promise.reject(new Error('no thread')) });
  const bench = createWorkbench();
  let isDone = false;
  void bench.lay(alone.growReady(deepest)).then(() => {
    isDone = true;
  });
  while (!isDone) {
    bench.workTurns(500);
    await new Promise((resolve) => { setImmediate(resolve); });
  }
  for (const plot of woods.plotsNear(deepest, 30)) assert.deepEqual(alone.grownAt(alone.plotUnder(woods.plotAt(plot, 'standing').middle), 'standing'), woods.plotAt(plot, 'standing'));
});

test('the forest floor is as full everywhere as it is beside a trail', () => {
  const voluna = buildPlanet(WORLD_SEED, volunaAt(RIFT_FRAME));
  const forest = createWoods(voluna, { isClear: () => true, pathMetres: () => Infinity });
  const ball = voluna.recipe.shape.radius;
  const place = voluna.recipe.places(WORLD_SEED)['giant-forest']!;
  const up = normalize(add(place.up, scale(place.toward, 90 / ball)));
  const east = anyPerpendicular(up);
  const north = cross(up, east);
  const low = forest.plotsNear(up, 25).flatMap((plot) => forest.plotAt(plot, 'low').plants);
  const spotAt = (aside: number, down: number): Vec3 => normalize(add(up, scale(add(scale(east, aside), scale(north, down)), 1 / ball)));
  const spotsHere = Array.from({ length: 1600 }, (_, index) => spotAt((index % 40) - 19.5, Math.floor(index / 40) - 19.5));
  const perSquare = (from: number, to: number): number => {
    const there = spotsHere.filter((spot) => forest.trailMetres(spot) >= from && forest.trailMetres(spot) < to);
    assert.ok(there.length > 40, `only ${there.length} spots from ${from} to ${to} metres off the trails`);
    const beside = there.map((spot) => low.filter((plant) => apartBy(scale(plant.up, ball), scale(spot, ball)) < 1).length / Math.PI);
    return beside.reduce((sum, count) => sum + count, 0) / there.length;
  };
  const [near, far] = [perSquare(2, 5), perSquare(8, 100)];
  assert.ok(far > 1.2, `${far.toFixed(2)} plants on a square metre far from the trails`);
  assert.ok(far > 0.75 * near, `${far.toFixed(2)} far from the trails and ${near.toFixed(2)} beside them`);
});

test('without tall groves the oak forest keeps its small trees and none of its big ones', () => {
  const TREES = ['oldTree', 'conifer', 'autumn'] as const;
  const heights = TREES.flatMap((name) => standingAround(deepest, 120).filter(({ kind }) => kind === name).map(({ size }) => size * FOREST_KINDS[name].room.to));
  assert.ok(heights.length > 60, `only ${heights.length} trees are left`);
  assert.ok(Math.max(...heights) <= TREES_KEPT.tallest, `a tree of ${Math.max(...heights).toFixed(1)} metres still stands`);
});

test('age makes a tree tall, broad and dense, and the young ask for less room', () => {
  const trees = standingAround(deepest, 120).filter(({ kind }) => kind === 'oldTree');
  const byAge = [...trees].sort((one, other) => one.full - other.full);
  const third = Math.floor(byAge.length / 3);
  const [young, old] = [byAge.slice(0, third), byAge.slice(-third)];
  assert.ok(third > 5, `only ${byAge.length} trees`);
  const mean = (all: typeof trees, of: (tree: (typeof trees)[number]) => number): number => all.reduce((sum, tree) => sum + of(tree), 0) / all.length;
  assert.ok(mean(old, ({ size }) => size) > 1.15 * mean(young, ({ size }) => size));
  assert.ok(mean(old, ({ wide }) => wide) > 1.15 * mean(young, ({ wide }) => wide));
  const asks = ({ size, wide }: (typeof trees)[number]): number => roomGrown(FOREST_KINDS.oldTree.room, size, wide).spread;
  assert.ok(mean(young, asks) < mean(old, asks), 'the young ask for as much room as the old');
});

test('every plant that grows is soft or has wood that says how it moves, and stones have neither', () => {
  const sown = Object.values(HABITAT).flatMap((habitat) => Object.keys(habitat.sown));
  const rigid = new Set(sown.filter((kind) => !(kind in PLANT_BENDING)));
  assert.deepEqual([...rigid].sort(), ['boulder', 'fallenOak', 'stone', 'wetStone']);
  assert.ok(softerBy(0.4, 0.5) > softerBy(1, 0.5), 'the young are as stiff as the old');
  assert.ok(stemOf('lupin')!.gives > 0);
  assert.equal(stemOf('oldTree'), undefined);
});

test('the woods begin beside another land gently: low plants first, then few and small trees, then more and larger', () => {
  const voluna = buildPlanet(WORLD_SEED, volunaAt(RIFT_FRAME));
  const rim = createWoods(voluna, { isClear: () => true, pathMetres: () => Infinity });
  const ball = voluna.recipe.shape.radius;
  const openAt = (up: Vec3): number => voluna.recipe.woodsOpen!.measure(up, WORLD_SEED);
  const place = voluna.recipe.places(WORLD_SEED)['giant-forest']!;
  const sideways = cross(place.up, place.toward);
  const spots = [-90, -45, 0, 45, 90].flatMap((aside) => [0, 40, 80, 120].map((ahead) => normalize(add(place.up, scale(add(scale(place.toward, ahead), scale(sideways, aside)), 1 / ball)))));
  const growing = (storey: 'standing' | 'low') => [...new Map(spots.flatMap((up) => rim.plotsNear(up, 24)).map((plot) => [plot, plot])).keys()].flatMap((plot) => rim.plotAt(plot, storey).plants);
  const trees = growing('standing').filter(({ kind }) => kind === 'oldTree' || kind === 'conifer' || kind === 'autumn').map((plant) => ({ ...plant, open: openAt(plant.up) }));
  const [first, last] = [trees.filter(({ open }) => open < 0.5), trees.filter(({ open }) => open > 0.9)];
  const mean = (all: typeof trees): number => all.reduce((sum, { size }) => sum + size, 0) / all.length;
  assert.ok(first.length > 3, `only ${first.length} trees at the rim`);
  assert.ok(mean(first) < 0.9 * mean(last), `${mean(first).toFixed(2)} at the rim, ${mean(last).toFixed(2)} within`);
  assert.ok(growing('low').filter(({ up }) => openAt(up) > 0.1 && openAt(up) < 0.4).length > 200, 'the floor is bare at the rim');
});
