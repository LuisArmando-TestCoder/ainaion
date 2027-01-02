/** @central A walk through the giant forest stays smooth. These tests hold what once made it stutter: ground drawn outside the picture, plants laid out anew for every picture, and the whole shade of the forest drawn at one go. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GroundPiece } from '../src/engine/gpu/ground-bake.ts';
import { spanOf } from '../src/engine/gpu/ground-spans.ts';
import { createShadeRenewal } from '../src/engine/gpu/shade-renewal.ts';
import { unseenTurn } from '../src/engine/gpu/shade-steps.ts';
import { TREE_SHADE, TREE_SHADE_LENS, TREE_SHADE_LENSES, TREE_SHADE_WGSL } from '../src/engine/gpu/shaders/tree-shade.wgsl.ts';
import { inView } from '../src/engine/gpu/terrain-pass.ts';
import { createWoodLists } from '../src/engine/gpu/wood-lists.ts';
import { add, hurried, normalize, rotateAround, scale, type Vec3 } from '../src/engine/math/index.ts';
import { sidePlanes } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { faceDirection } from '../src/engine/world/cube-sphere.ts';
import { type Tile, tileBounds, tilesAround } from '../src/engine/world/ground-tiles.ts';
import { buildPlanet, DAY_SECONDS, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import type { Lying, WoodPlant } from '../src/engine/world/woodland/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const { shape } = planet.recipe;
const home = planet.recipe.places(WORLD_SEED)['giant-forest']!;
const eye = scale(home.up, surfaceRadius(planet, home.up) + 2);
const SAMPLES = 8;
const NEAR_TILES = 8;
const planesToward = (ahead: Vec3) => sidePlanes(multiply(perspectiveReversedInfinite(1, 16 / 9, 0.05), lookAt(eye, add(eye, ahead), home.up)));

const groundOf = ({ face, column, row, span }: Tile): readonly Vec3[] => {
  const across = shape.chunksPerFace / span;
  return Array.from({ length: (SAMPLES + 1) ** 2 }, (_, spot): Vec3 => {
    const up = faceDirection(face, ((column + (spot % (SAMPLES + 1)) / SAMPLES) / across) * 2 - 1, ((row + Math.floor(spot / (SAMPLES + 1)) / SAMPLES) / across) * 2 - 1);
    return scale(up, surfaceRadius(planet, up));
  });
};

test('of the ground only what the picture can show is drawn, and none of that is left out', () => {
  const pieces = tilesAround(shape, eye).filter(({ span }) => span <= NEAR_TILES).map((tile, index) => {
    const points = groundOf(tile);
    const real = spanOf(Float32Array.from(points, (point) => Math.hypot(...point) - shape.radius));
    const whole: GroundPiece = { index, ...tileBounds(shape, tile), lowest: 0, span: { low: 0, high: shape.terrainCeiling } };
    return { points, whole, real: { ...whole, span: real } };
  });
  const drawn = { whole: 0, real: 0 };
  for (let turn = 0; turn < 8; turn++) {
    const planes = planesToward(rotateAround(home.toward, home.up, (turn / 8) * 2 * Math.PI));
    for (const { points, whole, real } of pieces) {
      const isShown = inView(shape, real, planes);
      if (points.some((point) => planes.every(([x, y, z, w]) => x * point[0] + y * point[1] + z * point[2] + w > 0))) assert.ok(isShown, 'ground inside the picture is not drawn');
      drawn.real += Number(isShown);
      drawn.whole += Number(inView(shape, whole, planes));
    }
  }
  assert.ok(drawn.real < drawn.whole * 0.75, `${drawn.real} pieces of ${drawn.whole}`);
});

const [LENS_AWAY, PIXEL] = [6, 0.0007];
const WALK = { metresEach: 0.1, pictures: 1800, perSecond: 60 } as const;
const sunAfter = (seconds: number): Vec3 => normalize([Math.cos((seconds / DAY_SECONDS) * 2 * Math.PI), Math.sin((seconds / DAY_SECONDS) * 2 * Math.PI), 0]);

test('on a walk the two shade pictures are never drawn together, and the wide one seldom', () => {
  const renewal = createShadeRenewal();
  const drawn = Array.from({ length: WALK.pictures }, (_, picture) => renewal.due({ around: [picture * WALK.metresEach, 0, 0], sun: sunAfter(picture / WALK.perSecond), turnAllowed: (layer) => unseenTurn(layer, 0.7, LENS_AWAY, PIXEL), standing: () => 1 }));
  assert.deepEqual(drawn[0], [0, 1]);
  assert.ok(drawn.slice(1).every((layers) => layers.length <= 1));
  const seconds = WALK.pictures / WALK.perSecond;
  const [near, wide] = [0, 1].map((layer) => drawn.filter((layers) => layers.includes(layer)).length) as [number, number];
  assert.ok(near >= seconds * 3 && near <= seconds * 10, `the near one ${near} times`);
  assert.ok(wide >= seconds / 2 && wide <= seconds * 2, `the wide one ${wide} times`);
});

test('each shade picture is read from where it was drawn', () => {
  Object.entries(TREE_SHADE_LENS.offsets).forEach(([name, offset]) => {
    assert.equal(TREE_SHADE_LENSES.offsets[name], offset);
    assert.equal(TREE_SHADE_LENSES.offsets[`wide${name[0]!.toUpperCase()}${name.slice(1)}`], TREE_SHADE_LENS.floats + offset);
  });
  const [spot] = TREE_SHADE_WGSL.split('fn sunLensSpot(')[1]!.split('\n}\n') as [string];
  assert.doesNotMatch(spot, /treeShadeLens\.(?!wide)/);
  const wideTaps = TREE_SHADE_WGSL.split('\n').filter((line) => /treeShadeTap\(.*, 1, |spot\.uv.*, 1, /.test(line));
  assert.ok(wideTaps.length >= 7 && wideTaps.every((line) => line.includes('spot.depth')));
});

test('neither shade picture waits for ever when the other is always wanted', () => {
  const renewal = createShadeRenewal();
  const drawn = Array.from({ length: 40 }, (_, picture) => renewal.due({ around: [0, 0, 0], sun: sunAfter(picture * 30), turnAllowed: () => 0.25, standing: () => 1 }));
  const count = (layer: number): number => drawn.filter((layers) => layers.includes(layer)).length;
  assert.ok(count(0) >= 40 / TREE_SHADE.rests[0] - 2 && count(1) >= Math.floor(40 / TREE_SHADE.rests[1]) - 1, `${count(0)} and ${count(1)}`);
});

test('a plant that grows where the shade was drawn renews it, and a jump draws both at once', () => {
  const renewal = createShadeRenewal();
  let grown = 1;
  const moment = (metres: number) => ({ around: [metres, 0, 0] as Vec3, sun: sunAfter(0), turnAllowed: () => 0.25, standing: () => grown });
  renewal.due(moment(0));
  const still = Array.from({ length: 100 }, () => renewal.due(moment(0))).flat();
  assert.deepEqual(still, []);
  grown = 2;
  assert.deepEqual(Array.from({ length: TREE_SHADE.plotsWait * 2 }, () => renewal.due(moment(0))).flat().sort(), [0, 1]);
  assert.deepEqual(renewal.due(moment(TREE_SHADE.jumps + 1)), [0, 1]);
});

const LOG: WoodPlant = { wood: 'storybook forest', kind: 'fallenOak', size: 1, wide: 1, full: 1, up: [0, 1, 0], foot: [0, 100, 0], own: 0.3 };
const models = hurried(woodModelsPatiently());

test('plants are laid out once for all pictures, and a log that has rolled is drawn where it lies', () => {
  let looked = 0;
  const plant = { ...LOG, kind: 'conifer', get up(): Vec3 {
    looked += 1;
    return LOG.up;
  } };
  const lens = { eye: [0, 100, 9] as Vec3, planes: [], detail: 1 };
  const still = createWoodLists();
  const plots = [{ middle: LOG.foot, reach: 20, plants: [plant] }];
  still.sort(plots, [], lens, models.models);
  const first = looked;
  still.sort(plots, [], lens, models.models);
  assert.ok(first > 0 && looked === first, 'the plant was laid out again');

  let lying = { middle: [0, 100, 0], along: [1, 0, 0] } as unknown as Lying;
  const rolling = createWoodLists(() => lying);
  const log = [{ middle: LOG.foot, reach: 20, plants: [LOG] }];
  rolling.sort(log, [], lens, models.models);
  lying = { middle: [2, 100, 1], along: [0, 0, 1] } as unknown as Lying;
  rolling.sort(log, [], lens, models.models);
  assert.deepEqual([...rolling.plants().slice(0, 3)], [2, 100, 1]);
});
