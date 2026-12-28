/** @central Holds the one density of the world: a land without additions is its base unchanged, volumes and carvers meet it without a step in height or slope, roofs stay whole except at the openings, and the router never uses a dearer technique than a box needs. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type BiomeVolume, type Box, type Carver, caveShaper, type Density, densityField, gently, landShaper, type Shaper, solidWorld } from '../src/engine/world/density/index.ts';
import { buildPlanet, planCave, shapeCave, solidAt, WORLD_SEED } from '../src/engine/world/index.ts';
import { riftAdditions } from '../src/engine/world/roots/rift-additions.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';
import { jumpsAt } from './support/density-borders.ts';

const plain: Shaper = { name: 'plain', technique: 'height', density: (x, y) => Math.sin(x / 9) - y };
const hill: BiomeVolume = { name: 'hill', technique: 'columns', box: { min: [-40, -40, -40], max: [40, 40, 40] }, rim: 15, density: (x, y, z) => 9 - Math.hypot(x, z) / 4 - y };
const pipe: Density = (x, y, z) => 4 - Math.hypot(x, y + 12, Math.max(0, Math.abs(z) - 20));
const cave: Carver = { name: 'cave', box: { min: [-12, -24, -32], max: [12, 0, 32] }, air: pipe, soft: 2 };
const shaft: Density = (x, _, z) => 4 - Math.hypot(x, z);
const roofed: Carver = { name: 'roofed', box: { min: [-20, -30, -20], max: [20, 20, 20] }, air: shaft, soft: 1, roof: { thick: 5, opens: () => 0 } };

test('a land that nothing is added to is its own base, the very same function', () => {
  assert.equal(densityField({ base: plain }).density, plain.density);
});

test('the shares of a volume and its base rise and rest without a step in slope or bend', () => {
  const step = 1e-3;
  for (const end of [0, 1]) for (const order of [1, 2]) {
    const inward = end === 0 ? step : -step;
    const change = order === 1 ? gently(end + inward) - gently(end) : gently(end + 2 * inward) - 2 * gently(end + inward) + gently(end);
    assert.ok(Math.abs(change) / step ** order < 0.2, `${end} ${order}`);
  }
  const same: BiomeVolume = { ...hill, density: plain.density };
  const { density } = densityField({ base: plain, volumes: [same, { ...same, box: { min: [0, -40, 0], max: [80, 40, 80] } }] });
  for (let x = -45; x < 90; x += 3.7) assert.ok(Math.abs(density(x, 2, 11) - plain.density(x, 2, 11)) < 1e-9);
});

test('volumes and carvers meet the land without a jump, and one that does not is caught', () => {
  const { density } = densityField({ base: plain, volumes: [hill], carvers: [cave] });
  assert.deepEqual(jumpsAt(density, hill.box), []);
  assert.deepEqual(jumpsAt(density, cave.box), []);
  const cut: Carver = { ...cave, box: { min: [-12, -24, -9], max: [12, 0, 9] } };
  assert.ok(jumpsAt(densityField({ base: plain, carvers: [cut] }).density, cut.box).length > 0);
});

test('a volume is itself in its heart, and hands over only the part that it does not inherit', () => {
  assert.equal(densityField({ base: plain, volumes: [hill] }).density(1, 2, 3), hill.density(1, 2, 3));
  const half = densityField({ base: plain, volumes: [{ ...hill, escapes: 0.5 }] }).density(1, 2, 3);
  assert.ok(Math.abs(half - (hill.density(1, 2, 3) + plain.density(1, 2, 3)) / 2) < 1e-12);
});

test('a carver leaves its roof whole, and breaks through only where it opens', () => {
  const closed = densityField({ base: plain, carvers: [roofed] }).density;
  const opened = densityField({ base: plain, carvers: [{ ...roofed, roof: { thick: 5, opens: () => 1 } }] }).density;
  for (let depth = 0.5; depth < 4; depth += 0.5) {
    assert.ok(closed(0, -depth, 0) > 0, `the roof is thin at ${depth}`);
    assert.ok(opened(0, -depth, 0) < 0, `the opening is shut at ${depth}`);
  }
  assert.ok(closed(0, -8, 0) < 0);
});

test('the router asks for the full volume only where a box is carved or shaped in full', () => {
  const { techniqueIn } = densityField({ base: plain, volumes: [hill], carvers: [cave] });
  assert.equal(techniqueIn({ min: [50, -5, 50], max: [60, 5, 60] }), 'height');
  assert.equal(techniqueIn({ min: [25, -5, 25], max: [30, 5, 30] }), 'columns');
  assert.equal(techniqueIn({ min: [0, -15, 0], max: [5, -9, 5] }), 'volume');
});

test('a spot is asked of the cheap lands first, and of the dear ones only when those have no rock there', () => {
  const asked: string[] = [];
  const part = (technique: 'height' | 'volume', holds: boolean) => ({ technique, holds: () => { asked.push(technique); return holds; } });
  assert.ok(solidWorld([part('volume', true), part('height', true)])([0, 0, 0]));
  assert.deepEqual(asked, ['height']);
});

test('a planet and a cave say the same as shapers as they do by themselves', () => {
  const planet = buildPlanet(WORLD_SEED);
  const land = landShaper(planet).density;
  const shape = shapeCave(planCave());
  const inCave = caveShaper(shape).density;
  const { radius, terrainCeiling } = planet.recipe.shape;
  const { min, max } = shape.bounds;
  let inRock = 0;
  for (let index = 0; index < 4000; index++) {
    const [across, along, up] = [0.754877, 0.56984, 0.438579].map((step) => (index * step) % 1) as [number, number, number];
    const [turn, height] = [along * Math.PI * 2, across * 2 - 1];
    const wide = Math.sqrt(1 - height * height);
    const far = radius + 1e-3 + up * terrainCeiling;
    const at = [Math.cos(turn) * wide * far, height * far, Math.sin(turn) * wide * far] as const;
    assert.equal(land(...at) > 0, solidAt(planet, at), at.join());
    const [x, y, z] = [across, up, along].map((share, axis) => min[axis]! + share * (max[axis]! - min[axis]!)) as [number, number, number];
    const column = shape.column(x, z);
    if (column) assert.equal(inCave(x, y, z), shape.rock(column, y));
    else assert.ok(inCave(x, y, z) > 0);
    if (inCave(x, y, z) > 0) inRock++;
  }
  assert.ok(inRock > 100 && inRock < 3900, `${inRock}`);
});

test('the rift meets all that is added to it', () => {
  const { stone } = shapeRoots();
  const { volumes = [], carvers = [] } = riftAdditions();
  const { stone: bare } = shapeRoots(undefined, {});
  const steepAlready = (box: Box): ReadonlySet<string> => new Set(jumpsAt(bare, box).map(String));
  for (const { name, box } of [...volumes, ...carvers]) {
    const steep = steepAlready(box);
    assert.deepEqual(jumpsAt(stone, box).filter((spot) => !steep.has(String(spot))), [], name);
  }
});
