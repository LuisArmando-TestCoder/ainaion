import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collisionsIn, problemsOf, sowBiome } from '../src/engine/world/placement-rules.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { BROKEN_COLOUR } from '../src/engine/world/broken-colour.ts';
import { FLOWERS, FULL_BLOOM } from '../src/engine/world/flora.ts';
import { BLADES, CLUMPS } from '../src/engine/world/grass-field.ts';
import { IMPRESSION } from '../src/engine/world/impressionism.ts';
import { WIND_WAVES } from '../src/engine/world/wind-params.ts';
import { MEADOW_GRASS_LOOK } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { WOODLAND_LOOK } from '../src/engine/gpu/shaders/woodland.wgsl.ts';
import { planCity } from '../preview/woodland/city-scene.ts';
import { type GuildName, GUILDS, toWater } from '../preview/woodland/valley-land.ts';
import { planValley, VALLEY_RULES } from '../preview/woodland/valley-plan.ts';
import { UNDERGROWTH } from '../preview/woodland/wood-scene.ts';
import { awayFrom, conditionsOf, createEcology, crownsThatKeepApart, curlOf, FOREST_DENSITY, FOREST_DRESS, type Land, perSquareMetre, type Flat, gapBetween, inDrifts, joined, meandering, near, parted, type Port, proposedBy, rulesOf, type Site, type Species, STREAM, trailFrom } from '../src/engine/world/woodland/index.ts';

const dice = diceOf(3, 7);
const stems = Array.from({ length: 400 }, (): Flat => [dice() * 70, dice() * 70]).reduce<Flat[]>((kept, at) => (kept.every((other) => Math.hypot(at[0] - other[0], at[1] - other[1]) > 6) ? [...kept, at] : kept), []);
const crowns = crownsThatKeepApart(stems.map((at) => ({ at, tall: 14 + dice() * 6, core: 1.5, reach: (angle) => 6 + Math.sin(angle * 3 + at[0]) })));

test('no two crowns share a piece of sky, and a gap stays between them', () => {
  let [touching, covered, total] = [0, 0, 0];
  for (let x = 10; x < 60; x += 0.2) for (let z = 10; z < 60; z += 0.2) {
    const over = crowns.filter((crown) => crown.holds(x, z)).length;
    total += 1;
    covered += Math.min(over, 1);
    touching += over > 1 ? 1 : 0;
  }
  assert.equal(touching, 0);
  assert.ok(covered / total > 0.5 && covered / total < 0.9, `the canopy covers ${(covered / total).toFixed(2)}`);
});

const giants = [[10, 1], [22, -2], [35, 2]].map(([x, z]) => ({ at: [x, z] as Flat, radius: 1.5, parts: 3 }));
const stream = parted(meandering({ toward: [1, 0], metres: 14, swing: 0.4, seed: 5 }), giants);

test('the stream neither gathers nor runs dry', () => {
  const flow = curlOf(stream);
  for (let turn = 0; turn < 300; turn++) {
    const [x, z] = [dice() * 40, dice() * 20 - 10];
    const gathers = (flow(x + STREAM.probe, z)[0] - flow(x - STREAM.probe, z)[0] + flow(x, z + STREAM.probe)[1] - flow(x, z - STREAM.probe)[1]) / (2 * STREAM.probe);
    assert.ok(Math.abs(gathers) < 1e-6, `${gathers}`);
  }
});

test('a trail winds past every giant without entering one, and never meets itself', () => {
  for (const start of [-6, -3, 0, 3, 6]) {
    const { points } = trailFrom(stream, [0, start], 45);
    assert.ok(points.at(-1)![0] > 25, 'it gets somewhere');
    for (const [x, z] of points) for (const { at, radius } of giants) assert.ok(Math.hypot(x - at[0], z - at[1]) > radius);
    points.forEach((one, index) => points.slice(index + 6).forEach((other) => assert.ok(Math.hypot(one[0] - other[0], one[1] - other[1]) > 0.6)));
  }
});

const RECIPE = {
  flower: { room: { stem: 0.02, spread: 0.2, from: 0, to: 0.5 }, suits: [], sizes: [0.8, 1.2], perSquare: 8, likes: [near('toTrail', 3, 5), awayFrom('toTrail', 0.8, 1.2), inDrifts(4, 0.5, 2)] },
  tree: { room: { stem: 0.8, spread: 3, from: 6, to: 18 }, suits: [], sizes: [0.8, 1.2], perSquare: 0.1, likes: [awayFrom('toTrail', 2, 3)] },
} as const satisfies Record<string, Species>;

test('a sown wood keeps every rule and leaves the trail open', () => {
  const siteAt = (x: number, z: number): Site => ({ x, z, toTrail: Math.abs(z - 15), toTrunk: 9, light: 0.5, wet: 0.5, slope: 0 });
  const rules = rulesOf(RECIPE);
  const placed = sowBiome(rules, proposedBy(RECIPE, { squareMetres: 900, spot: (roll) => [roll() * 30, roll() * 30], siteAt }, 4));
  assert.deepEqual(problemsOf({ wood: rules }), []);
  assert.deepEqual(collisionsIn(rules, placed), []);
  assert.ok(placed.filter(({ kind }) => kind === 'flower').length > 150);
  for (const { kind, spot } of placed) assert.ok(Math.abs(spot[2] - 15) > (kind === 'tree' ? 2 : 0.8));
});

test('bridges join only what may be joined, miss every trunk and keep apart in the air', () => {
  const trees = stems.map(([x, z], host) => ({ at: [x, 0, z] as const, radius: 0.7, host }));
  const ports = trees.map(({ at, host }): Port => ({ kind: host % 5 ? 'house' : 'lantern', at: [at[0], 8 + (host % 3) * 2, at[2]], host, carries: 2 }));
  const joints = joined(ports, trees, { lengths: [4, 12], steepest: 0.35, clears: 0.8, apart: 1.6 });
  assert.ok(joints.length > 10);
  joints.forEach(({ from, to }, index) => {
    const [a, b] = [ports[from]!, ports[to]!];
    assert.ok(a.kind === 'house' && b.kind === 'house');
    for (const { at, host } of trees) if (host !== a.host && host !== b.host) assert.ok(gapBetween([a.at[0], 0, a.at[2]], [b.at[0], 0, b.at[2]], at, at) > 1.4);
    for (const other of joints.slice(index + 1)) if (![other.from, other.to].some((end) => end === from || end === to)) assert.ok(gapBetween(a.at, b.at, ports[other.from]!.at, ports[other.to]!.at) > 1.6);
  });
  ports.forEach(({ carries }, port) => assert.ok(joints.filter(({ from, to }) => from === port || to === port).length <= carries));
});

test('the forest wears the meadow itself, never a copy, and only grows it denser', () => {
  assert.equal(FOREST_DRESS.shading.petals, FULL_BLOOM);
  assert.equal(FOREST_DRESS.line.waves, WIND_WAVES);
  assert.equal(FOREST_DRESS.light.hours, IMPRESSION);
  assert.equal(FOREST_DRESS.texture.dabs, BROKEN_COLOUR);
  assert.equal(WOODLAND_LOOK.grass, MEADOW_GRASS_LOOK);
  const meadow = { blades: BLADES, clumps: CLUMPS, flowers: FLOWERS };
  for (const name of ['blades', 'clumps', 'flowers'] as const) {
    const [grown, times] = [perSquareMetre(FOREST_DRESS.layers[name]), FOREST_DENSITY[name]];
    assert.ok(times > 1 && Math.abs(grown / perSquareMetre(meadow[name]) - times) < 1e-9, `${name} grows ${times} times as dense`);
    assert.notEqual(FOREST_DRESS.layers[name].salt, meadow[name].salt);
  }
});

const side = 24;
const slope: Land = { side, metres: 4, heights: Float32Array.from({ length: side * side }, (_, cell) => 0.25 * 4 * Math.floor(cell / side) + 2 * Math.sin((cell % side) / 3)) };
const grove = createEcology(slope, conditionsOf(slope), GUILDS, (cell) => cell < side);
const lived = Array.from({ length: 220 }, (_, year) => {
  if (year === 160) grove.strike(() => 0.3);
  return grove.year();
});

test('a grove neither makes nor loses nitrogen, and settles where it breathes out what it catches', () => {
  for (const { nitrogen } of lived) assert.ok(Math.abs(nitrogen / lived[0]!.nitrogen - 1) < 1e-9);
  const { caught, breathed } = lived[159]!;
  assert.ok(Math.abs(caught / breathed - 1) < 0.02, `it catches ${caught} and breathes ${breathed}`);
});

test('a grove struck by a storm breathes out more than it catches, then grows back', () => {
  assert.ok(lived[160]!.breathed > lived[160]!.caught);
  assert.ok(lived[160]!.living < 0.7 * lived[159]!.living);
  assert.ok(lived[219]!.living > 0.9 * lived[159]!.living, `${lived[219]!.living} of ${lived[159]!.living}`);
});

test('every kind of the golden valley can stand, and nothing planted there touches anything it must not', () => {
  assert.deepEqual(problemsOf({ valley: VALLEY_RULES, wood: rulesOf(UNDERGROWTH) }), []);
  const { placed, isOpen, lived: valley } = planValley();
  assert.deepEqual(collisionsIn(VALLEY_RULES, placed), []);
  assert.deepEqual([...new Set(placed.map(({ kind }) => kind))].sort(), Object.keys(VALLEY_RULES.elements).sort());
  assert.ok(placed.every(({ kind, spot: [x, , z] }) => kind === 'golden' || (kind === 'wetStone' ? toWater(x, z) > -0.8 : isOpen(x, z, 0))), 'the trail, the river, the falls and the log stay free');
  for (const guild of Object.keys(GUILDS) as GuildName[]) assert.ok(valley.ecology.livingAt(guild).reduce((sum, value) => sum + value, 0) > 100, `${guild} lives on`);
});

test('every bridge of the birdhouse city joins two trees and passes clear of trunks and houses', () => {
  const { trunks, houses, ports, bridges } = planCity();
  assert.ok(houses.length > 40 && bridges.length > 20);
  for (const { from, to } of bridges) {
    const [a, b] = [ports[from]!.at, ports[to]!.at];
    assert.notEqual(houses[from]!.host, houses[to]!.host);
    houses.forEach(({ at }, index) => assert.ok(index === from || index === to || gapBetween(a, b, at, at) > 0.75, `bridge ${from}-${to} meets house ${index}`));
    trunks.forEach(({ foot: [x, , z], girth }, host) => assert.ok(host === houses[from]!.host || host === houses[to]!.host || gapBetween([a[0], 0, a[2]], [b[0], 0, b[2]], [x, 0, z], [x, 0, z]) > girth, `bridge ${from}-${to} meets trunk ${host}`));
  }
});
