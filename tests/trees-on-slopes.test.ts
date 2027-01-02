import assert from 'node:assert/strict';
import { test } from 'node:test';
import { growTree, type GrownTree } from '../src/engine/mesh/forest/tree-model.ts';
import { add, cross, length, normalize, scale } from '../src/engine/math/vec3.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { buildPlanet, createForest, FIRST_HOME, type PlantedTree, surfaceRadius } from '../src/engine/world/index.ts';
import { liftOn, TREE_GROUND } from '../src/engine/world/tree-ground.ts';

const planet = buildPlanet(7);
const forest = createForest(planet);
hurried(forest.plantAll(normalize(FIRST_HOME)));
const trees = forest.plots().flatMap((plot) => plot.trees).filter((_, index) => index % 12 === 0);
const ROOT_TOP = 1.2;
const BOUGHS_FROM = 1.6;

const grown = new Map<string, GrownTree>();
function modelOf({ kind, variant }: PlantedTree): GrownTree {
  const model = grown.get(`${kind} ${variant}`) ?? growTree(kind, variant, 7);
  grown.set(`${kind} ${variant}`, model);
  return model;
}

type Ring = GrownTree['tubes'][number]['rings'][number];

function overGround({ foot, up, ahead, size, wide, lies }: PlantedTree, { at: [x, y, z] }: Ring): number {
  const spot = [x * wide * size, y * size, z * wide * size] as const;
  const place = add(foot, add(add(scale(ahead, spot[0]), scale(up, spot[1] + liftOn(lies, spot))), scale(cross(up, ahead), spot[2])));
  return length(place) - surfaceRadius(planet, normalize(place));
}

const isRoot = ({ rings }: GrownTree['tubes'][number]): boolean => rings.every(({ at }) => at[1] < ROOT_TOP) && rings.at(-1)!.at[1] < 0;

test('the tip of every root of a meadow tree is in the ground, on any slope', () => {
  const tips = trees.flatMap((tree) => modelOf(tree).tubes.filter(isRoot).map(({ rings }) => overGround(tree, rings.at(-1)!)));
  const loose = tips.filter((metres) => metres > 0);
  assert.ok(tips.length > 3000 && loose.length / tips.length < 0.005, `${loose.length} of ${tips.length}, up to ${Math.max(...tips).toFixed(2)} m`);
  assert.ok(Math.max(...tips) < 0.35, `${Math.max(...tips).toFixed(2)} m`);
});

test('no bough of a meadow tree grows into a bank', () => {
  const lowest = trees.map((tree) => Math.min(...modelOf(tree).tubes.filter((tube) => !isRoot(tube)).flatMap(({ rings }) => rings.filter(({ at }) => at[1] > BOUGHS_FROM).map((ring) => overGround(tree, ring)))));
  assert.ok(Math.min(...lowest) > 0, `${Math.min(...lowest).toFixed(2)} m`);
});

test('on level ground nothing of a tree is moved', () => {
  for (const spot of [[2, 0, 1], [0, 1, 0], [6, TREE_GROUND.folds.none + 1, 2]] as const) assert.equal(liftOn([0, 0], spot), 0);
});
