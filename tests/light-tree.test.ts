import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { dot, length } from '../src/engine/math/vec3.ts';
import { growFoot, seenAs, surfaceRootsOf, trunkOf } from '../src/engine/mesh/roots/tree-trunk.ts';
import { lakeBedAt } from '../src/engine/mesh/roots/far-garden.ts';
import { growLightTree } from '../src/engine/mesh/roots/light-tree-body.ts';
import { perchesOn } from '../src/engine/mesh/roots/perches.ts';
import { type Body, createBody, JUNGLE_MATTER, JUNGLE_VERTEX_FLOATS, MATTER_STEP, type PlantBody } from '../src/engine/mesh/roots/plant-body.ts';
import { isBuried } from '../src/engine/mesh/roots/wood-grown.ts';
import { buttressAt, crestAt, type WoodSkin } from '../src/engine/world/roots/jungle-trees.ts';
import { LIGHT_TREE, lightTreePlan } from '../src/engine/world/roots/light-tree.ts';
import { createGiantFlesh } from '../src/engine/mesh/roots/giant-flesh.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { CALM_AIR, PLANET, rootSpace } from '../src/engine/world/index.ts';

const DEEPEST_OF_THE_TRUNK = -4;
const GAP = 0.12;
const MOST = { near: 235000, afar: 85000 } as const;
const HEAD = 2;
const STEP = 0.8;
const STRIDE = 0.1;
const ACROSS = Array.from({ length: 31 }, (_, stride) => (stride - 15) * STRIDE);

const tree = growLightTree();
const trunk = trunkOf(lightTreePlan);
const footWith = (skin: WoodSkin): Body => {
  const body = createBody();
  growFoot(body, lightTreePlan, 'whole', lakeBedAt);
  body.mould(skin, seenAs('whole'));
  return body;
};
const grownFoot = footWith(LIGHT_TREE.recipe.skin);

const crestOf = (index: number, y: number): readonly [x: number, y: number, z: number] => trunk.columnAt(index, { out: 1, aside: 0, even: 0.5 }, y);

test('every root of the tree of light lies on the ground from the trunk to its tip, and ends in it', () => {
  const roots = surfaceRootsOf(lightTreePlan, 2, lakeBedAt);
  assert.ok(roots.length > 10);
  for (const { points, girths } of roots) {
    const gaps = points.map(([x, y, z], step) => y - girths[step]! - lakeBedAt(x, z));
    assert.ok(Math.max(...gaps) < GAP, `a root hangs ${Math.max(...gaps).toFixed(2)} m over the ground`);
    const [x, y, z] = points.at(-1)!;
    assert.ok(y < lakeBedAt(x, z), 'its tip is buried');
  }
});

test('the trunk of the tree of light goes down into the islet on every side', () => {
  lightTreePlan.buttresses.forEach((_, index) => {
    const [x, y, z] = crestOf(index, DEEPEST_OF_THE_TRUNK + 0.25);
    assert.ok(y < lakeBedAt(x, z), `a buttress ends ${(y - lakeBedAt(x, z)).toFixed(1)} m over the ground`);
  });
});

test('the crest of a buttress and its reach tell the same curve', () => {
  for (const buttress of lightTreePlan.buttresses) for (const y of [-3, -1, 0, 1, 3]) {
    assert.ok(Math.abs(crestAt(buttress, buttressAt(buttress, y) / buttress.reach) - y) < 1e-6);
  }
});

test('nobody walks through a buttress of the tree of light', () => {
  const space = rootSpace({ foot: [0, PLANET.radius, 0], inward: [0.2, 0.1, 1] });
  const flesh = createGiantFlesh(space, CALM_AIR);
  hurried(flesh.takePatiently({ jungle: { rows: new Float32Array(0), runs: [], lays: new Float32Array(0) }, grown: new Map(), lightTree: tree }));
  lightTreePlan.buttresses.forEach((_, index) => {
    for (let y = 3; y > DEEPEST_OF_THE_TRUNK; y -= 0.25) {
      const [x, , z] = crestOf(index, y);
      const ground = lakeBedAt(x, z);
      if (y - ground < STEP) return;
const long = Math.hypot(x, z);
      const stands = (aside: number): boolean => flesh.holds(space.worldOf([x - (z / long) * aside + LIGHT_TREE.at[0], ground + LIGHT_TREE.foot + 0.1, z + (x / long) * aside + LIGHT_TREE.at[1]]));
      const stopped = ACROSS.filter(stands).length * STRIDE;
      assert.ok(stopped > 0.3, `buttress ${index} stops a walk across it for only ${stopped.toFixed(2)} m where its crest is ${(y - ground).toFixed(1)} m high`);
    }
  });
});

const matterAt = (bytes: Uint8Array, vertex: number): number => Math.floor(bytes[vertex * JUNGLE_VERTEX_FLOATS * 4 + 28]! / MATTER_STEP);

test('every corner of the tree of light is a real place, and both its bodies keep to their budget', () => {
  for (const which of ['near', 'afar'] as const) {
    const { vertices, triangles }: PlantBody = tree[which];
    const metres = new Float32Array(vertices);
    for (let at = 0; at < metres.length; at += JUNGLE_VERTEX_FLOATS) assert.ok(metres.subarray(at, at + 3).every(Number.isFinite));
    assert.ok(triangles.length / 3 < MOST[which], `${which}: ${triangles.length / 3}`);
  }
});

test('moss, epiphytes and flowers live on the near tree', () => {
  const bytes = new Uint8Array(tree.near.vertices);
  const kinds = new Map<number, number>();
  for (let vertex = 0; vertex < bytes.length / (JUNGLE_VERTEX_FLOATS * 4); vertex++) kinds.set(matterAt(bytes, vertex), (kinds.get(matterAt(bytes, vertex)) ?? 0) + 1);
  for (const matter of ['bark', 'leaf', 'fern', 'moss', 'petal'] as const) assert.ok((kinds.get(JUNGLE_MATTER[matter]) ?? 0) > 500, matter);
});

test('a perch lies on open bark within its heights, and looks away from the wood', () => {
  const { wood } = grownFoot;
  const seated = perchesOn(wood)({ high: [HEAD, 12], girth: [0, Infinity] });
  const dice = diceOf(77, 1);
  for (let index = 0; index < 200; index++) {
    const perch = seated(dice)!;
    assert.ok(perch.at[1] > HEAD - 1 && perch.at[1] < 13);
    assert.ok(Math.abs(length(perch.out) - 1) < 1e-6);
    assert.ok(wood.parts.filter((part) => isBuried(perch.at, undefined, [part])).length <= 1);
  }
});

function agreementWith({ wood }: Body): number {
  const [stem, ...others] = wood.parts;
  const met = others.flatMap((part) => Array.from({ length: part.end - part.first }, (_, index) => wood.rowAt(part.first + index))).flatMap(({ at, normal }) => {
    const nearness = stem!.nearnessOf(at, 0.02);
    return nearness && nearness.metres > -0.02 ? [dot(normal, nearness.out)] : [];
  });
  assert.ok(met.length > 30);
  return met.reduce((sum, own) => sum + own, 0) / met.length;
}

test('where a piece of wood enters the trunk, growing together turns its light the way of the trunk', () => {
  const { skin } = LIGHT_TREE.recipe;
  const [grown, laid] = [agreementWith(grownFoot), agreementWith(footWith({ ...skin, joins: 0 }))];
  assert.ok(grown > laid + 0.25, `${grown.toFixed(2)} after ${laid.toFixed(2)}`);
});
