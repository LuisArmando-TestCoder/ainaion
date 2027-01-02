/** @central A tree or a giant is drawn while any part of it touches the edges of a picture, and only then: no corner of what is drawn lies outside the parts that are asked, and a picture that looks past them asks for nothing. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { liftOn } from '../src/engine/world/tree-ground.ts';
import { createTreeLists, modelOf } from '../src/engine/gpu/forest-lists.ts';
import { GIANT } from '../src/engine/life/giant/plan.ts';
import { parseGiant } from '../src/engine/life/giant/rig.ts';
import { createSkinParts } from '../src/engine/life/giant/skin-parts.ts';
import { transformByDualQuaternion } from '../src/engine/math/dual-quaternion.ts';
import type { Plane } from '../src/engine/math/frustum.ts';
import { carriageOf, readSkinPatiently, type SkinnedMesh } from '../src/engine/math/skinned-mesh.ts';
import { add, cross, distanceBetween, dot, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { TREE_VERTEX } from '../src/engine/mesh/forest/tree-brush.ts';
import { growTree, treeMesh } from '../src/engine/mesh/forest/tree-model.ts';
import { type TreeParts, treePartsOf } from '../src/engine/mesh/forest/tree-parts.ts';
import { createGiants } from '../src/engine/physics/giants.ts';
import { createRippleField } from '../src/engine/physics/ripples.ts';
import { type Band, buildPlanet, FOREST, type PlantedTree, TREE_KINDS, WORLD_SEED } from '../src/engine/world/index.ts';

const SEED = 7;
const SHORT = 32767;
const CHECKED_EVERY = 3;
const FINE: readonly Band[] = ['near', 'middle'];

const grown = TREE_KINDS.flatMap((kind) => Array.from({ length: FOREST.variants }, (_, variant) => ({ kind, variant, tree: growTree(kind, variant, SEED) })));
const parted = new Map(grown.map(({ kind, variant, tree }) => [modelOf({ kind, variant }), treePartsOf({ near: treeMesh(tree, 'near'), far: treeMesh(tree, 'far'), speck: treeMesh(tree, 'speck') })]));
const partsOf = (model: number): TreeParts => parted.get(model)!;

function placesIn(vertices: ArrayBuffer): readonly Vec3[] {
  const view = new DataView(vertices);
  return Array.from({ length: Math.floor(vertices.byteLength / TREE_VERTEX.bytes / CHECKED_EVERY) }, (_, index) => [0, 1, 2].map((axis) => {
    const from = index * CHECKED_EVERY * TREE_VERTEX.bytes;
    return view.getFloat32(from + axis * 4, true) + (view.getInt16(from + TREE_VERTEX.offset + axis * 2, true) / SHORT) * TREE_VERTEX.offsetSpan;
  }) as unknown as Vec3);
}

const standing = ({ kind, variant }: Pick<PlantedTree, 'kind' | 'variant'>, more: Partial<PlantedTree> = {}): PlantedTree => ({ kind, variant, foot: [0, 440, 0], up: [0, 1, 0], ahead: normalize([0.6, 0, 0.8]), size: 1, wide: 1, own: 0.3, lies: [0, 0], ...more });
const planeToward = (way: Vec3, from: Vec3): Plane => [...way, -dot(way, from)];
const listed = (tree: PlantedTree, planes: readonly Plane[]): number => {
  const lists = createTreeLists(partsOf);
  lists.sort([{ middle: tree.up, centre: tree.foot, top: 441, reach: 40, trees: [tree] }], { eye: add(tree.foot, [0, 2, 0]), planes });
  return lists.count();
};

test('the parts of every tree hold every corner of its finer meshes', () => {
  for (const { kind, variant, tree } of grown) {
    const { parts } = partsOf(modelOf({ kind, variant })).branchByBranch;
    for (const band of FINE) for (const place of placesIn(treeMesh(tree, band).vertices)) {
      assert.ok(parts.some(({ middle, reach }) => distanceBetween(middle, place) <= reach), `${kind} ${variant}, ${band}: a corner at ${place.map((metres) => metres.toFixed(2)).join(', ')} belongs to no part`);
    }
  }
});

test('a tree on a slope is drawn as long as the last of its corners is in the picture', () => {
  for (const { kind, variant, tree } of grown) {
    const stands = standing({ kind, variant }, { size: FOREST.largest, wide: 1 + FOREST.widens, lies: [0.5, -0.4] });
    const aside = cross(stands.up, stands.ahead);
    const places = placesIn(treeMesh(tree, 'middle').vertices).map(([x, y, z]) => {
      const spot: Vec3 = [x * stands.wide * stands.size, y * stands.size, z * stands.wide * stands.size];
      return add(stands.foot, add(scale(stands.ahead, spot[0]), add(scale(stands.up, spot[1] + liftOn(stands.lies, spot)), scale(aside, spot[2]))));
    });
    for (const way of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], normalize([1, -1, 1])] as readonly Vec3[]) {
      const last = places.reduce((best, place) => (dot(place, way) > dot(best, way) ? place : best));
      assert.ok(listed(stands, [planeToward(way, last)]) > 0, `${kind} ${variant} is not listed toward ${way.join(', ')}`);
    }
  }
});

test('a tree is not drawn for the empty ground below its crown', () => {
  const tree = standing({ kind: 'crown', variant: 0 });
  const underGround = planeToward([0, -1, 0], add(tree.foot, [0, -2.5, 0]));
  const fromSide = planeToward([1, 0, 0], add(tree.foot, [4, 0, 0]));
  assert.equal(listed(tree, [fromSide]), 1, 'the crown reaches four metres aside');
  assert.equal(listed(tree, [fromSide, underGround]), 0, 'nothing of it reaches the ground there');
});

test('a giant is met by every edge its skin reaches, and by none well beyond it', () => {
  const asset = parseGiant(readFileSync('assets/giant.bin'));
  const giants = createGiants(asset, buildPlanet(WORLD_SEED), [0, 1, 0], createRippleField());
  for (let step = 0; step < 90; step++) giants.step(1 / 60, step / 60, () => [0, 0, 0], giants.each.map((giant) => giant.middle()));
  const reading = readSkinPatiently(asset.vertices, GIANT.height);
  let read = reading.next();
  while (!read.done) read = reading.next();
  const skin: SkinnedMesh = read.value;
  const meets = createSkinParts(asset);
  for (const giant of giants.each) {
    const bones = giant.bonesInto(new Float32Array(asset.bones.length * 8));
    const carried = asset.bones.map((_, bone) => ({ real: [...bones.subarray(bone * 8, bone * 8 + 4)], dual: [...bones.subarray(bone * 8 + 4, bone * 8 + 8)] })) as unknown as Parameters<typeof carriageOf>[2];
    const places = Array.from({ length: Math.floor(skin.places.length / 3 / 7) }, (_, index) => transformByDualQuaternion(carriageOf(skin, index * 7, carried), [...skin.places.subarray(index * 21, index * 21 + 3)] as unknown as Vec3));
    for (const way of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as readonly Vec3[]) {
      const farthest = Math.max(...places.map((place) => dot(place, way)));
      const seenPast = (metres: number): boolean => meets(bones, GIANT.height, (middle, reach) => dot(middle, way) + reach > metres);
      assert.ok(seenPast(farthest), `a giant vanishes toward ${way.join(', ')}`);
      assert.ok(!seenPast(farthest + GIANT.height * 0.2), `a giant is drawn from far beyond it toward ${way.join(', ')}`);
    }
  }
});
