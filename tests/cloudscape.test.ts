/** @central The towering clouds. The walk along a view trusts the shell to say how much clear air lies ahead, so a claim that is too long would cut holes into clouds; and a planet that asks for no clouds must keep the thin layer untouched. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, hurried, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { cellToward, CLOUD_SHELL, type Cloudscape, depthKept, depthsIn, firstPlan, heapsOf, keptDepth, PLANET, SEA_OF_CLOUDS, SUNSET_TOWERS, towardCell } from '../src/engine/world/index.ts';
import { cloudShadeMapWgsl } from '../src/engine/gpu/shaders/cloud-shade.wgsl.ts';
import { cloudscapeFarWgsl } from '../src/engine/gpu/shaders/cloudscape.wgsl.ts';
import { skyWgsl } from '../src/engine/gpu/shaders/composite.wgsl.ts';

const SEED = 7;
const { across, layers, insideMetres, clearMetres } = CLOUD_SHELL;
const SHOWN = { towers: SUNSET_TOWERS, sea: SEA_OF_CLOUDS };
const depths = { towers: hurried(depthsIn(SUNSET_TOWERS, PLANET.radius, SEED)), sea: hurried(depthsIn(SEA_OF_CLOUDS, PLANET.radius, SEED)) };

function directions(count: number): Vec3[] {
  const dice = createRng(SEED);
  return Array.from({ length: count }, () => normalize([dice() - 0.5, dice() - 0.5, dice() - 0.5]));
}

const spotOf = ({ bottom, top }: Cloudscape, up: Vec3, layer: number): Vec3 => scale(up, PLANET.radius + bottom + ((layer + 0.5) * (top - bottom)) / layers);

function overcast(kept: Uint8Array): number {
  const ups = directions(4000);
  return ups.filter((up) => {
    const [column, row] = cellToward(up).map(Math.round) as [number, number];
    return Array.from({ length: layers }, (_, layer) => kept[(layer * across + row) * across + column]!).some((value) => value > 140);
  }).length / ups.length;
}

test('every direction has its place in the shell and finds its way back', () => {
  for (const up of directions(5000)) assert.ok(distanceBetween(towardCell(...cellToward(up)), up) < 1e-9);
});

test('a kept depth tells the same metres again', () => {
  for (const metres of [-40, -22, -3, 0, 2.5, 10]) assert.ok(Math.abs(depthKept(keptDepth(metres)) - metres) < 1e-9, `${metres}`);
  assert.equal(depthKept(keptDepth(99)), insideMetres);
  assert.equal(depthKept(keptDepth(-99)), -clearMetres);
});

test('the shell, its folds included, never promises more clear air than there is, and knows when it is in a cloud', () => {
  for (const [name, cloudscape] of Object.entries(SHOWN)) {
    const balls = heapsOf(cloudscape, PLANET.radius, SEED);
    const kept = depths[name as keyof typeof depths];
    const dice = createRng(SEED + 1);
    let inClouds = 0;
    for (let sample = 0; sample < 1500; sample++) {
      const [column, row, layer] = [across, across, layers].map((size) => Math.floor(dice() * size)) as [number, number, number];
      const spot = spotOf(cloudscape, towardCell(column, row), layer);
      const depth = balls.reduce((most, { at, radius }) => Math.max(most, radius - distanceBetween(at, spot)), -Infinity);
      const told = depthKept(kept[(layer * across + row) * across + column]! / 255);
      assert.ok(told >= Math.max(depth, -clearMetres) - 0.5 || told >= insideMetres - 0.1, `${name}: ${told.toFixed(1)} m told, ${depth.toFixed(1)} m true`);
      if (depth > 1) inClouds += 1;
      if (depth > 1) assert.ok(told > 0.5, `${name}: a cloud is missing`);
      if (depth < -insideMetres - 0.5) assert.ok(told < 0, `${name}: a cloud too many`);
    }
    assert.ok(inClouds > 50);
  }
});

test('clouds stay inside their shell, and the same seed grows the same clouds', () => {
  for (const cloudscape of Object.values(SHOWN)) {
    const heaps = heapsOf(cloudscape, PLANET.radius, SEED).filter(({ isHeap }) => isHeap);
    assert.ok(heaps.every(({ at, radius }) => length(at) + radius < PLANET.radius + cloudscape.top + radius * 0.6));
    assert.deepEqual(heapsOf(cloudscape, PLANET.radius, SEED)[100], heapsOf(cloudscape, PLANET.radius, SEED)[100]);
  }
});

test('towers leave the sky open and a sea of clouds closes it', () => {
  const [open, closed] = [overcast(depths.towers), overcast(depths.sea)];
  assert.ok(open > 0.2 && open < 0.65, `towers cover ${open.toFixed(2)}`);
  assert.ok(closed > 0.8, `the sea covers ${closed.toFixed(2)}`);
});

test('only a planet that asks for them has towering clouds', () => {
  const first = firstPlan(SEED);
  const clouded = { ...first, recipe: { ...first.recipe, clouds: SUNSET_TOWERS } };
  assert.equal(first.recipe.clouds, undefined);
  for (const shader of [skyWgsl, cloudShadeMapWgsl]) {
    assert.doesNotMatch(shader(first), /cloudShell/);
    assert.match(shader(clouded), /cloudShell/);
  }
});

test('the far clouds stand on their own: they declare no name another shader could own, and call nothing but themselves', () => {
  const plan = firstPlan(SEED);
  const wgsl = cloudscapeFarWgsl(SUNSET_TOWERS, plan, { group: 1, shell: 7, sampler: 8 });
  const declared = [...wgsl.matchAll(/^(?:fn|const|struct|@group\(1\) @binding\([78]\) var) (\w+)/gm)].map(([, name]) => name!);
  assert.ok(declared.length >= 10);
  assert.deepEqual(declared.filter((name) => !/^(farCloud|cloudsFar$)/.test(name)), []);
  const builtIn = new Set(['vec2f', 'vec3f', 'vec4f', 'f32', 'abs', 'select', 'length', 'normalize', 'cross', 'cos', 'sin', 'dot', 'sqrt', 'pow', 'max', 'min', 'exp', 'mix', 'smoothstep', 'textureSampleLevel', 'group', 'binding', 'for', 'if', 'return']);
  const called = new Set([...wgsl.matchAll(/(\w+) ?\(/g)].map(([, name]) => name!));
  assert.deepEqual([...called].filter((name) => !builtIn.has(name) && !declared.includes(name)), []);
});
