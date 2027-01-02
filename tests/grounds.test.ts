/** @central Holds O's rule that every soil of the universe wears its layers: whatever stands in GROUNDS runs from a hand's width or more down to a grain, is drawn by its function in the shaders it names, and the land of every planet lays them all. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { groundsWearLayers } from '../lint/grounds-wear-layers.js';
import { functionsReached } from '../scripts/shader-reach.mjs';
import { GROUNDS } from '../src/engine/gpu/shaders/grounds.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { hasSand } from '../src/engine/world/planet-recipe.ts';
import { COMPARED } from '../verify/compared-planets.ts';
import { SHADERS } from '../verify/shader-sources.ts';

const BROAD = 0.12;
const FINE = 0.005;
const OPEN_LAND = new Set([...Object.values(GROUNDS).filter(({ in: shaders }) => shaders.includes('terrain')).map(({ drawnBy }) => drawnBy), 'thatched']);
const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'grounds-wear-layers': groundsWearLayers } } }, rules: { 'ainaion/grounds-wear-layers': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename: string): number => new Linter().verify(code, config, { filename }).length;

test('every ground runs from broad to fine', () => {
  for (const [name, { layers }] of Object.entries(GROUNDS)) {
    const sizes = layers.map(({ metres }) => metres);
    assert.ok(layers.length >= 4, `${name} has too few layers`);
    assert.ok(Math.max(...sizes) >= BROAD && Math.min(...sizes) <= FINE, `${name} runs from ${Math.max(...sizes)} to ${Math.min(...sizes)}`);
  }
});

test('every ground is drawn by its layers in the shaders it names', () => {
  const reached = new Map<string, ReadonlySet<string>>();
  for (const [name, { drawnBy, in: shaders }] of Object.entries(GROUNDS)) {
    for (const shader of shaders) {
      if (!reached.has(shader)) reached.set(shader, functionsReached(SHADERS[shader]!, 'fragment'));
      assert.ok([...reached.get(shader)!].some((called) => called === drawnBy || called.endsWith(`_${drawnBy}`)), `${shader} does not lay ${name}`);
    }
  }
});

test('the land of every planet lays every ground it has, and old grass over it', () => {
  for (const [planet, recipe] of Object.entries(COMPARED)) {
    const reached = functionsReached(terrainWgsl({ recipe, seed: 7 }), 'fragment');
    for (const laid of OPEN_LAND) if (laid !== 'duneAt' || hasSand(recipe)) assert.ok(reached.has(laid), `${planet} has no ${laid}`);
  }
});

test('ground in a flat colour is refused, and what is no ground passes', () => {
  const flat = 'const W = `let floor = meadowColor(p, biome) * 0.6;`;';
  assert.equal(complaints(flat, 'src/engine/gpu/shaders/new-hall.wgsl.ts'), 1);
  assert.equal(complaints('const W = `let floor = sodded(p, up, meadowColor(p, biome), pixel);`;', 'src/engine/gpu/shaders/new-hall.wgsl.ts'), 0);
  assert.equal(complaints(flat, 'src/engine/gpu/shaders/grass.wgsl.ts'), 0);
});
