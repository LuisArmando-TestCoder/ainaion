import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeGroundOn, landRadius, sitesOn, surveyPatiently } from '../src/app/survey.ts';
import { routeThrough } from '../src/engine/life/index.ts';
import { add, cross, dot, hurried, length, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { growTree, treeMesh } from '../src/engine/mesh/forest/tree-model.ts';
import { TREE_VERTEX } from '../src/engine/mesh/forest/tree-brush.ts';
import { TREAD } from '../src/engine/gpu/shaders/ground-map.wgsl.ts';
import { buildPlanet, buildTimber, createForest, createGroundMap, FOREST, type Deck, GROUND_MAP, hangingWoods, PATHS, type PlantedTree, rockModels, rocksFrom, surfaceRadius, templeGrounds, templeOn, TREE_KINDS, CROWN_ROOM, type TreeKind, WAY_ROOM, walkwaysOf, WORLD_SEED } from '../src/engine/world/index.ts';

const WALKER = { tall: 2.1, over: 0.12, few: 3 } as const;
const planet = buildPlanet(WORLD_SEED);
const models = rockModels(WORLD_SEED);
const sites = sitesOn(planet);
const survey = hurried(surveyPatiently(planet, sites, models));
const isFree = freeGroundOn(planet, sites, routeThrough(survey.route));
const rocks = rocksFrom(planet, models, survey.rocks, isFree);
const work = buildTimber(survey.timber, rocks.all, models, landRadius(planet, rocks));
const temple = templeOn(planet)!;
const walkways = walkwaysOf(work, temple);
const low = walkways.lowPlaces((direction) => surfaceRadius(planet, direction));
const groundMap = createGroundMap(survey.paths, [], [...templeGrounds(temple), ...low]);

const ROOM_BANDS = ['close', 'near'] as const;
type RoomBand = (typeof ROOM_BANDS)[number];
const ROOM_TO_SPARE = 0.25;
const shapes = new Map<string, readonly Vec3[]>();
function shapeOf(kind: TreeKind, variant: number, band: RoomBand = 'near'): readonly Vec3[] {
  const name = `${kind} ${variant} ${band}`;
  if (!shapes.has(name)) {
    const { vertices } = treeMesh(growTree(kind, variant, WORLD_SEED), band);
    const view = new DataView(vertices);
    shapes.set(name, Array.from({ length: view.byteLength / TREE_VERTEX.bytes }, (_, index) => [0, 1, 2].map((axis) => view.getFloat32(index * TREE_VERTEX.bytes + axis * 4, true) + (view.getInt16(index * TREE_VERTEX.bytes + TREE_VERTEX.offset + axis * 2, true) / 32767) * TREE_VERTEX.offsetSpan) as unknown as Vec3));
  }
  return shapes.get(name)!;
}

const inWorld = ({ foot, up, ahead, size, wide }: PlantedTree, [x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x * size * wide), add(scale(up, y * size), scale(cross(up, ahead), z * size * wide))));

function leavesInTheWay(tree: PlantedTree, places: typeof walkways.places): number {
  const reach = (CROWN_ROOM[tree.kind].crown + CROWN_ROOM[tree.kind].tall) * tree.size + 4;
  const near = places.filter(({ at }) => length(sub(at, tree.foot)) < reach);
  if (near.length === 0) return 0;
  return shapeOf(tree.kind, tree.variant).filter((corner) => {
    const point = inWorld(tree, corner);
    return near.some(({ at, up, half }) => {
      const away = sub(point, at);
      const height = dot(away, up);
      return height > WALKER.over && height < WALKER.tall && length(sub(away, scale(up, height))) < half;
    });
  }).length;
}

function plantedWith(entersWay?: typeof walkways.isEnteredBy): readonly PlantedTree[] {
  const isClear = (direction: Vec3, metres: number): boolean => isFree(direction, metres) && !rocks.crowdsTrees(direction, metres) && groundMap.pathMetres(direction) > Math.min(metres + PATHS.treesBeside, GROUND_MAP.reach * 0.99);
  const forest = createForest(planet, isClear, hangingWoods(rocks, entersWay), entersWay);
  hurried(forest.plantAll(sites.home));
  return forest.plots().flatMap(({ trees }) => trees);
}

const deckOver = (tree: PlantedTree, height: number): Deck => {
  const middle = add(tree.foot, scale(tree.up, height * tree.size));
  const at = [-6, -3, 0, 3, 6].map((metres) => add(middle, scale(tree.ahead, metres)));
  return { ...work.decks[0]!, at, along: at.map(() => tree.ahead), across: at.map(() => cross(tree.up, tree.ahead)), half: 0.8 };
};

test('the room kept for a tree of each kind holds every leaf of it', () => {
  for (const kind of TREE_KINDS) {
    const room = CROWN_ROOM[kind];
    const places = Array.from({ length: FOREST.variants }, (_, variant) => ROOM_BANDS.flatMap((band) => shapeOf(kind, variant, band))).flat();
    const filled = { trunk: 0, crown: 0, tall: 0 };
    for (const [x, y, z] of places) {
      const part = y < WAY_ROOM.crownFrom ? 'trunk' : 'crown';
      filled[part] = Math.max(filled[part], Math.hypot(x, z));
      filled.tall = Math.max(filled.tall, y);
    }
    for (const part of ['trunk', 'crown', 'tall'] as const) {
      assert.ok(filled[part] < room[part], `the ${part} of ${kind} fills ${filled[part]} of ${room[part]}`);
      assert.ok(room[part] - filled[part] < ROOM_TO_SPARE, `the ${part} of ${kind} fills only ${filled[part]} of ${room[part]}`);
    }
  }
});

test('no tree of the world grows into a stair, a landing, a bridge or the temple', () => {
  const trees = plantedWith(walkways.isEnteredBy);
  assert.ok(trees.length > 6000, `${trees.length} trees`);
  const inTheWay = trees.filter((tree) => leavesInTheWay(tree, walkways.places) > WALKER.few);
  assert.deepEqual(inTheWay.map(({ kind, foot }) => ({ kind, foot })), []);
});

test('a way built through trees, on a rock or in the meadow, is left free by them and by no others', () => {
  const trees = plantedWith();
  const hung = trees.filter(({ foot, up }) => length(foot) - surfaceRadius(planet, up) > 6);
  const picked = [trees.find(({ kind }) => kind === 'crown')!, (hung[0] ?? trees.findLast(({ size }) => size < FOREST.smallest))!];
  for (const tree of picked) {
    const crossing = walkwaysOf({ decks: [deckOver(tree, 0.6 * CROWN_ROOM[tree.kind].tall)] });
    assert.ok(leavesInTheWay(tree, crossing.places) > WALKER.few, `the ${tree.kind} fills the way when nothing is asked of it`);
    const left = plantedWith(crossing.isEnteredBy);
    assert.ok(trees.length - left.length < 30, `${trees.length - left.length} trees gone`);
    assert.deepEqual(left.filter((other) => leavesInTheWay(other, crossing.places) > WALKER.few), []);
  }
});

test('grass, flowers and pillars stay off the ground under every low stair and bridge', () => {
  assert.ok(low.length > 100);
  for (const { up } of low) assert.ok(groundMap.pathMetres(up) < TREAD.bare, `${groundMap.pathMetres(up)} m`);
});
