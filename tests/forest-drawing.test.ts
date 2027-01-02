import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sidePlanes } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { add, cross, distanceBetween, dot, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { TREE_MATTERS, TREE_VERTEX } from '../src/engine/mesh/forest/tree-brush.ts';
import { growTree, treeMesh } from '../src/engine/mesh/forest/tree-model.ts';
import { createTreeLists, easedReach, metresToStem, shownIn, type TreeRun } from '../src/engine/gpu/forest-lists.ts';
import { FOREST_LOOK, forestDrawWgsl, INSTANCE_FLOATS } from '../src/engine/gpu/shaders/forest.wgsl.ts';
import { TREE_CAST_WGSL } from '../src/engine/gpu/shaders/tree-cast.wgsl.ts';
import { TREE_SHADE_WGSL } from '../src/engine/gpu/shaders/tree-shade.wgsl.ts';
import { BAND_NAMES, buildPlanet, clearOfGrounds, createForest, FIRST_HOME, KINDS, type PlantedTree, type Plot } from '../src/engine/world/index.ts';

const planet = buildPlanet(7);
const forest = createForest(planet, clearOfGrounds(planet));
hurried(forest.plantAll(FIRST_HOME));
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
  const bandsOf = (tree: PlantedTree): number => BAND_NAMES.filter((band) => shownIn(metresToStem(tree, eye), band).share > 0).length;
  const close = trees.filter((tree) => distanceBetween(tree.foot, eye) < 10).reduce((sum, tree) => sum + bandsOf(tree), 0);
  const listed = Array.from({ length: lists.count() }, (_, index) => lists.data().slice(index * INSTANCE_FLOATS, index * INSTANCE_FLOATS + 3)).filter((foot) => distanceBetween([...foot] as unknown as Vec3, eye) < 10).length;
  assert.equal(listed, close);
});

test('trees behind the lens, behind a portal and beyond the horizon are passed over', () => {
  const [right, ahead] = [standing.ahead, standing.up];
  const forward = add([0, 0, 0], right);
  const planesToward = (way: Vec3): ReturnType<typeof sidePlanes> => sidePlanes(multiply(perspectiveReversedInfinite(1, 1.7, 0.1), lookAt(eye, add(eye, way), ahead)));
  const all = createTreeLists().sort(plots, { eye, planes: [] });
  const [seen, behind] = [forward, scale(forward, -1)].map((way) => createTreeLists().sort(plots, { eye, planes: planesToward(way) })) as [readonly TreeRun[], readonly TreeRun[]];
  const beyond = createTreeLists().sort(plots, { eye, planes: [[forward[0], forward[1], forward[2], -1000]] });
  assert.ok(drawnBy(all) < trees.length / 2, 'the far side of the planet is not listed');
  assert.ok(drawnBy(seen) > 0 && drawnBy(behind) > 0);
  assert.ok(drawnBy(seen) + drawnBy(behind) < drawnBy(all) * 0.75, 'trees outside the view are passed over');
  assert.equal(drawnBy(beyond), 0);
});

test('only the few trees near the line from lens to being are drawn see-through', () => {
  const being = add(eye, scale(standing.ahead, 5));
  const runs = createTreeLists().sort(plots, { eye, planes: [], being });
  const veiling = drawnBy(runs, (run) => run.isVeiling);
  assert.ok(veiling > 0 && veiling < 24, `${veiling} trees`);
  assert.equal(drawnBy(createTreeLists().sort(plots, { eye, planes: [] }), (run) => run.isVeiling), 0);
});

test('a lens anywhere in a tree, from its foot to its top, may see through that tree', () => {
  for (const tree of trees.filter((_, index) => index % 97 === 0)) {
    const plot = [{ middle: tree.up, centre: tree.foot, top: 0, reach: 20, trees: [tree] }];
    for (const share of [0.1, 0.5, 1]) {
      const inside = add(add(tree.foot, scale(tree.up, KINDS[tree.kind].tall * tree.size * share)), scale(tree.ahead, 0.5));
      const runs = createTreeLists().sort(plot, { eye: inside, planes: [], being: add(tree.foot, scale(tree.ahead, 7)) });
      assert.ok(runs.length > 0 && runs.every(({ isVeiling }) => isVeiling), `${tree.kind} seen from ${share} of its height`);
    }
  }
});

test('an empty wood draws nothing', () => {
  assert.deepEqual(createTreeLists().sort([] as readonly Plot[], { eye, planes: [] }), []);
});

test('only the see-through entry may throw a pixel away, and stored shade holds no moving body', () => {
  const [plain, veil] = forestDrawWgsl(firstPlan(7)).split('fn veilFragment');
  assert.ok(!plain!.includes('discard'));
  assert.equal(veil!.match(/discard/g)?.length, 1);
  assert.ok(!TREE_CAST_WGSL.includes('discard'));
  assert.ok(!/capsule|bodiesShadow/i.test(TREE_CAST_WGSL + TREE_SHADE_WGSL));
});

test('the shade on a leaf is read where the leaf rests, so swaying does not make it flash', () => {
  assert.match(forestDrawWgsl(firstPlan(7)), /treeShadeWithin\(rest \+/);
});

test('a change of sharpness moves the bands little by little', () => {
  assert.equal(easedReach(undefined, 0.6, 10, 0.08), 0.6);
  assert.ok(Math.abs(easedReach({ reach: 1, seconds: 10 }, 0.6, 10.5, 0.08) - 0.96) < 1e-9);
  assert.equal(easedReach({ reach: 1, seconds: 10 }, 0.99, 11, 0.08), 0.99);
});

test('a lens inside a trunk or among the leaves is never covered by bark or by one huge leaf', () => {
  const [, veil] = forestDrawWgsl(firstPlan(7)).split('fn veilFragment');
  assert.match(veil!, /isWood && isInnerSide/);
  assert.match(veil!, /greenAt\(in\.world\)/);
  assert.ok(FOREST_LOOK.greenGoneByLens > FOREST_LOOK.goneByLens);
});

test('no corner of a tree is thrown out of the picture alone, which would drag a shard across it', () => {
  assert.match(forestDrawWgsl(firstPlan(7)), /out\.clip = frame\.viewProjection \* vec4f\(world, 1\.0\);/);
});

test('every face of wood turns outward and its placing mirrors it, so its inner side is the front face', () => {
  assert.match(forestDrawWgsl(firstPlan(7)), /cross\(up, tree\.ahead\.xyz\) \* local\.z/);
  const { vertices, indices } = treeMesh(growTree('crown', 0, 7), 'far');
  const view = new DataView(vertices);
  const at = (vertex: number): Vec3 => [0, 1, 2].map((axis) => view.getFloat32(vertex * TREE_VERTEX.bytes + axis * 4, true) + (view.getInt16(vertex * TREE_VERTEX.bytes + TREE_VERTEX.offset + axis * 2, true) / 32767) * TREE_VERTEX.offsetSpan) as unknown as Vec3;
  const normalOf = (vertex: number): Vec3 => [0, 1, 2].map((axis) => view.getInt8(vertex * TREE_VERTEX.bytes + TREE_VERTEX.normal + axis) / 127) as unknown as Vec3;
  const isWood = (vertex: number): boolean => view.getUint8(vertex * TREE_VERTEX.bytes + TREE_VERTEX.traits) === TREE_MATTERS.indexOf('wood');
  const faces = Array.from({ length: indices.length / 3 }, (_, face) => [...indices.slice(face * 3, face * 3 + 3)]).filter(([first]) => isWood(first!));
  const outward = faces.filter(([a, b, c]) => dot(cross(sub(at(b!), at(a!)), sub(at(c!), at(a!))), normalOf(a!)) > 0);
  assert.ok(faces.length > 100 && outward.length / faces.length > 0.97, `${outward.length} of ${faces.length} faces turn outward`);
});
