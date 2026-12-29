/** @central The far caves hold together: one can walk from the foot of the vine past the tree of light and the temple, through the gallery of glowworms and up into the forest, with air over the head and water no deeper than one can wade. What is hung in them hangs on rock, and what the rock hides is truly hidden. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { farTemple } from '../src/engine/mesh/roots/far-temple-stones.ts';
import { besideCore } from '../src/engine/mesh/roots/root-mesh.ts';
import { FAR_CAVE, farFloor, ledgeAt, ledgeTurns, ROUTE, STONE_BOAT } from '../src/engine/world/roots/far-cave.ts';
import { hiddenFromFar } from '../src/engine/world/roots/far-sight.ts';
import { SPARK_FLOATS, SPARK_KINDS, sowFarSparks } from '../src/engine/world/roots/far-sparks.ts';
import { FAR_TEMPLE } from '../src/engine/world/roots/far-temple.ts';
import { CAVE_RIVER, FAR_LAKE } from '../src/engine/world/roots/cave-rivers.ts';
import { farShareAt } from '../src/engine/world/roots/far-zone.ts';
import { plainAt } from '../src/engine/world/roots/gorge.ts';
import { crystals, LIGHT_TREE, lotuses } from '../src/engine/world/roots/light-tree.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';
import { ROOT_STONE, shapeRoots } from '../src/engine/world/roots/root-shape.ts';

const HEAD = 1.8;
const WADES = 1.4;
const TILE = 16;
const NEAR_VOXEL = 1.75;
const { stone } = shapeRoots();
const THROUGH_GATE = 34;
const onRoute = ROUTE.spots.filter(({ along }) => along > THROUGH_GATE).map(({ at: [x, z] }): Spot => [x, farFloor(x, z), z]);

test('the whole way is open over the head and never steeper than one can walk', () => {
  onRoute.forEach(([x, y, z], index) => {
    assert.ok(stone(x, y + HEAD, z) < 0, `shut at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    const before = onRoute[index - 1];
    if (!before) return;
    const metres = Math.hypot(x - before[0], z - before[2]);
    assert.ok(Math.abs(y - before[1]) < metres * 0.95 + 0.4, `a step of ${(y - before[1]).toFixed(1)} m at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  });
});

test('the ledge winds up the doline to the floor of the forest with air over it', () => {
  const most = [1, 2, 3, 4].reduce((turned) => {
    const [x, , z] = ledgeAt(turned);
    return ledgeTurns(x, z);
  }, 1);
  for (let turned = 0.08; turned < most - 0.02; turned += 0.02) {
    const [atX, y, atZ] = ledgeAt(turned);
    assert.ok(stone(atX, y + HEAD, atZ) < 0, `shut at turn ${turned.toFixed(2)}`);
    assert.ok(stone(atX, y - 2, atZ) > 0, `nothing under the feet at turn ${turned.toFixed(2)}`);
  }
  const [endX, top, endZ] = ledgeAt(most);
  assert.ok(Math.abs(top - plainAt(endX, endZ)) < 0.5);
});

test('no water in the far caves is deeper than one can wade', () => {
  for (const { at: [x, z] } of ROUTE.spots) for (const [aside, ahead] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]] as const) {
    const water = CAVE_RIVER.waterAt(x + aside, z + ahead);
    if (water && water.toBank < 0) assert.ok(water.level - farFloor(x + aside, z + ahead) < WADES, `too deep at ${(x + aside).toFixed(0)}, ${(z + ahead).toFixed(0)}`);
  }
});

test('every sight at what the rock is said to hide of the far caves ends in stone', () => {
  const dice = createRng(11);
  const inOpen: readonly Spot[] = [[-212, -205, -322], [-190, -215, -300], [-60, -240, -130], [0, -240, 90], [0, -240, 130], [30, -240, 170], [-343, 180, 380], [-228, 175, -300], [0, -120, 118], [0, -140, 80], ...[0.3, 0.8, 1.2, 1.45].map((turned): Spot => {
    const [x, y, z] = ledgeAt(turned);
    return [x, y + 3, z];
  })];
  for (const eye of [...inOpen, ...onRoute.filter((_, index) => index % 9 === 0).map(([x, y, z]): Spot => [x, y + 4, z])]) {
    const hides = hiddenFromFar(eye);
    for (let ray = 0; ray < 160; ray++) {
      const [rise, turn] = [dice() * 2 - 1, dice() * 2 * Math.PI];
      const flat = Math.sqrt(1 - rise * rise);
      const at = (metres: number): Spot => [eye[0] + Math.cos(turn) * flat * metres, eye[1] + rise * metres, eye[2] + Math.sin(turn) * flat * metres];
      let metres = 1;
      while (metres < 700 && stone(...at(metres)) <= 0) metres += Math.max(0.7, -stone(...at(metres)) * 0.9);
      if (metres < 700) assert.ok(!hides(at(metres), TILE), `${eye.map(Math.round).join()} sees ${at(metres).map(Math.round).join()}`);
    }
  }
});

test('every wall one can see through the gate is drawn', () => {
  const dice = createRng(12);
  for (const x of [-10, 0, 10]) for (const z of [62, 80, 105]) {
    const eye: Spot = [x, -255, z];
    const hides = hiddenFromFar(eye);
    for (let ray = 0; ray < 900; ray++) {
      const [aside, rise] = [(dice() - 0.5) * 1.3, (dice() - 0.5) * 0.7];
      const size = Math.hypot(1, aside, rise);
      const at = (metres: number): Spot => [x + (aside / size) * metres, eye[1] + (rise / size) * metres, z - metres / size];
      let metres = 1;
      while (metres < 700 && stone(...at(metres)) <= 0) metres += Math.max(0.7, -stone(...at(metres)) * 0.9);
      if (metres < 700) assert.ok(!hides(at(metres), TILE), `${eye.join()} sees ${at(metres).map(Math.round).join()}`);
    }
  }
});

test('every wall one can see from the way lies inside a box that is given a skin', () => {
  const boxes = [ROOT_STONE.core, ...besideCore(NEAR_VOXEL)];
  const isSkinned = (at: Spot): boolean => boxes.some(({ min, max }) => at.every((metres, axis) => metres >= min[axis]! && metres <= max[axis]!));
  for (const [x, y, z] of onRoute.filter((_, index) => index % 5 === 0)) for (let ray = 0; ray < 400; ray++) {
    const [rise, turn] = [1 - (2 * ray + 1) / 400, ray * 2.399963];
    const flat = Math.sqrt(1 - rise * rise);
    const at = (metres: number): Spot => [x + Math.cos(turn) * flat * metres, y + 4 + rise * metres, z + Math.sin(turn) * flat * metres];
    let metres = 1;
    while (metres < 500 && stone(...at(metres)) <= 0) metres += Math.max(0.5, -stone(...at(metres)) * 0.9);
    if (metres < 500 && farShareAt(at(metres)) >= 1) assert.ok(isSkinned(at(metres)), `no skin at ${at(metres).map(Math.round).join()}`);
  }
});

test('the glowworms hang in open air a hand under the rock, and are thickest in the gallery', () => {
  const { rows, dots, butterflies } = sowFarSparks(stone, []);
  const worms = Array.from({ length: dots }, (_, index) => rows.subarray(index * SPARK_FLOATS, (index + 1) * SPARK_FLOATS)).filter((row) => row[4] === SPARK_KINDS.worm);
  for (const [x, y, z] of worms) assert.ok(stone(x!, y!, z!) < 0.05 && stone(x!, y!, z!) > -1.2, `a dot floats at ${x}, ${y}, ${z}`);
  assert.ok(worms.filter(([x]) => x! < -300).length > worms.length * 0.6);
  assert.ok(butterflies > 20 && butterflies < 60);
});

test('lotuses float on water, crystals stand on the islet, and the temple stands on the mountain', () => {
  assert.ok(lotuses().length > 40);
  for (const { at: [x, , z] } of lotuses()) assert.ok(farFloor(x, z) < FAR_LAKE.level);
  for (const { foot: [x, y, z] } of crystals()) assert.ok(stone(x, y - 0.6, z) > 0, `a crystal over nothing at ${x}, ${y}, ${z}`);
  const { corners } = farTemple().masonry;
  const lowest = corners.reduce((least, metres, at) => (at % 3 === 1 ? Math.min(least, metres) : least), Infinity);
  for (const [dx, dz] of [[5, 5], [-5, 5], [5, -5], [-5, -5], [0, 0]] as const) assert.ok(farFloor(FAR_TEMPLE.at[0] + dx, FAR_TEMPLE.at[1] + dz) > lowest);
  assert.ok(FAR_TEMPLE.floor > farFloor(...FAR_TEMPLE.at));
});

test('the tree of light and the boat have room under their roofs', () => {
  assert.ok(stone(LIGHT_TREE.at[0], LIGHT_TREE.foot + LIGHT_TREE.recipe.tall + 4, LIGHT_TREE.at[1]) < 0);
  const [x, z] = STONE_BOAT.at;
  const under = Array.from({ length: 40 }, (_, step) => farFloor(x, z) + 1 + step).find((y) => stone(x, y, z) > 0);
  assert.ok(under !== undefined && under - farFloor(x, z) > 12, 'the boat hangs too low');
});

test('the far caves end where the great cave and the open land begin', () => {
  assert.equal(farShareAt([0, FAR_CAVE.low + 5, 90]), 0);
  assert.equal(farShareAt([-343, 170, 440]), 0);
  assert.equal(farShareAt([0, -146, -20]), 0);
  assert.equal(farShareAt([-28, -240, -150]), 1);
});
