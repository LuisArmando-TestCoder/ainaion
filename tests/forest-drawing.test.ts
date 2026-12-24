import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sidePlanes } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { add, distanceBetween, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createTreeLists, easedReach, type TreeRun } from '../src/engine/gpu/forest-lists.ts';
import { forestDrawWgsl, INSTANCE_FLOATS } from '../src/engine/gpu/shaders/forest.wgsl.ts';
import { TREE_CAST_WGSL } from '../src/engine/gpu/shaders/tree-cast.wgsl.ts';
import { TREE_SHADE_WGSL } from '../src/engine/gpu/shaders/tree-shade.wgsl.ts';
import { buildPlanet, clearOfGrounds, createForest, FIRST_HOME, type Plot } from '../src/engine/world/index.ts';

const planet = buildPlanet(7);
const forest = createForest(planet, clearOfGrounds(planet));
while (forest.plantFrom(FIRST_HOME));
const plots = forest.plots();
const trees = plots.flatMap((plot) => plot.trees);
const standing = trees.reduce((best, tree) => (distanceBetween(tree.up, FIRST_HOME) < distanceBetween(best.up, FIRST_HOME) ? tree : best));
const eye = add(standing.foot, scale(standing.up, 1.7));
const drawnBy = (runs: readonly TreeRun[], chosen: (run: TreeRun) => boolean = () => true): number => runs.filter(chosen).reduce((sum, { count }) => sum + count, 0);

test('every tree close by is listed once for each band it stands in, and runs never overlap', () => {
  const lists = createTreeLists();
  const runs = lists.sort(plots, { eye, planes: [] });
  assert.equal(drawnBy(runs), lists.count());
  runs.reduce((next, { first, count }) => {
    assert.equal(first, next);
    return first + count;
  }, 0);
  const close = trees.filter((tree) => distanceBetween(tree.foot, eye) < 10).length;
  const listed = Array.from({ length: lists.count() }, (_, index) => lists.data().slice(index * INSTANCE_FLOATS, index * INSTANCE_FLOATS + 3)).filter((foot) => distanceBetween([...foot] as unknown as Vec3, eye) < 10).length;
  assert.equal(listed, close);
});

test('trees behind the lens, behind a portal and beyond the horizon are passed over', () => {
  const [right, ahead] = [standing.ahead, standing.up];
  const forward = add([0, 0, 0], right);
  const planes = sidePlanes(multiply(perspectiveReversedInfinite(1, 1.7, 0.1), lookAt(eye, add(eye, forward), ahead)));
  const all = createTreeLists().sort(plots, { eye, planes: [] });
  const seen = createTreeLists().sort(plots, { eye, planes });
  const beyond = createTreeLists().sort(plots, { eye, planes: [[forward[0], forward[1], forward[2], -1000]] });
  assert.ok(drawnBy(all) < trees.length / 2, 'the far side of the planet is not listed');
  assert.ok(drawnBy(seen) < drawnBy(all) * 0.6 && drawnBy(seen) > 0);
  assert.equal(drawnBy(beyond), 0);
});

test('only the few trees near the line from lens to being are drawn see-through', () => {
  const being = add(eye, scale(standing.ahead, 5));
  const runs = createTreeLists().sort(plots, { eye, planes: [], being });
  const veiling = drawnBy(runs, (run) => run.isVeiling);
  assert.ok(veiling > 0 && veiling < 24, `${veiling} trees`);
  assert.equal(drawnBy(createTreeLists().sort(plots, { eye, planes: [] }), (run) => run.isVeiling), 0);
});

test('an empty wood draws nothing', () => {
  assert.deepEqual(createTreeLists().sort([] as readonly Plot[], { eye, planes: [] }), []);
});

test('only the see-through entry may throw a pixel away, and stored shade holds no moving body', () => {
  const [plain, veil] = forestDrawWgsl(7).split('fn veilFragment');
  assert.ok(!plain!.includes('discard'));
  assert.equal(veil!.match(/discard/g)?.length, 1);
  assert.ok(!TREE_CAST_WGSL.includes('discard'));
  assert.ok(!/capsule|bodiesShadow/i.test(TREE_CAST_WGSL + TREE_SHADE_WGSL));
});

test('the shade on a leaf is read where the leaf rests, so swaying does not make it flash', () => {
  assert.match(forestDrawWgsl(7), /treeShadeWithin\(rest \+/);
});

test('a change of sharpness moves the bands little by little', () => {
  assert.equal(easedReach(undefined, 0.6, 10, 0.08), 0.6);
  assert.ok(Math.abs(easedReach({ reach: 1, seconds: 10 }, 0.6, 10.5, 0.08) - 0.96) < 1e-9);
  assert.equal(easedReach({ reach: 1, seconds: 10 }, 0.99, 11, 0.08), 0.99);
});
