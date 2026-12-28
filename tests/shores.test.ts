import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { RIVER_MESH, riverBody } from '../src/engine/mesh/river-mesh.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { biomesOf, buildPlanet, createWoods, FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { banksOf, directionIn, RIVER_SHORE, RIVERS } from '../src/engine/world/rivers/index.ts';
import { heightOf } from '../src/engine/world/planet-recipe.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const FAR = 99;
const STEEP = { from: 60, to: 90, every: 5 };
const LONGEST_CUT = 1;
const rivers = VOLUNA_OF_THE_WORLD.rivers!;
const { radius } = VOLUNA_OF_THE_WORLD.shape;
const { lines } = rivers.netOf(WORLD_SEED);
const banks = banksOf(rivers, WORLD_SEED);

interface AtEdge { readonly beside: (metres: number) => Vec3 }

const edges: readonly AtEdge[] = lines.flatMap((line) => line.slice(1, -1).flatMap(({ at: [x, z], half, leaves }, before): readonly AtEdge[] => {
  if (leaves > 0) return [];
  const [from, to] = [line[before]!.at, line[before + 2]!.at];
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return [-1, 1].map((side) => ({ beside: (metres) => directionIn(rivers.country, [x - (side * (half + metres) * (to[1] - from[1])) / long, z + (side * (half + metres) * (to[0] - from[0])) / long]) }));
}));

const tilted = (up: Vec3, degrees: number): Vec3 => {
  const aside = normalize([up[1], -up[0], 0]);
  const angle = (degrees * Math.PI) / 180;
  return [0, 1, 2].map((axis) => up[axis]! * Math.cos(angle) + aside[axis]! * Math.sin(angle)) as unknown as Vec3;
};

test('no grass grows on a face steeper than sixty degrees', () => {
  const { biomeAt } = biomesOf(VOLUNA_OF_THE_WORLD);
  edges.forEach(({ beside }) => {
    const up = beside(12);
    for (let degrees = STEEP.from; degrees <= STEEP.to; degrees += STEEP.every) assert.equal(biomeAt(scale(up, radius), tilted(up, degrees), WORLD_SEED).meadow, 0);
  });
});

test('water never ends in a straight cut, but narrows to a point where it springs', () => {
  const { corners } = riverBody(rivers, WORLD_SEED);
  const wide = RIVER_MESH.across + 1;
  const cornerAt = (corner: number): Vec3 => [0, 1, 2].map((axis) => corners[corner * RIVER_MESH.floats + axis]!) as unknown as Vec3;
  const widths = Array.from({ length: corners.length / RIVER_MESH.floats / wide }, (_, row) => distanceBetween(cornerAt(row * wide), cornerAt(row * wide + wide - 1)));
  lines.forEach((line) => {
    const spring = scale(directionIn(rivers.country, line[0]!.at), radius + line[0]!.level);
    const nearest = widths.filter((_, row) => distanceBetween(cornerAt(row * wide + wide / 2 - 0.5), spring) < line[0]!.half * 1.1);
    assert.ok(Math.min(...nearest) < LONGEST_CUT, `${Math.min(...nearest)} m`);
  });
});

test('all along the water the ground is damp sand at the edge, dry sand beyond it, and far from it no shore at all', () => {
  const cover = VOLUNA_OF_THE_WORLD.cover!.shore!;
  const straightest = edges.reduce(({ most, now }, { beside }) => {
    const blends = cover.measure(beside(0), WORLD_SEED) < RIVER_SHORE.damp.from + RIVER_SHORE.damp.frays && rivers.cover.measure(beside(0), WORLD_SEED) > 0.5;
    const run = blends ? 0 : now + RIVERS.pointMetres;
    return { most: Math.max(most, run), now: run };
  }, { most: 0, now: 0 }).most;
  assert.ok(straightest <= 2 * RIVERS.pointMetres, `${straightest} m of water without a shore`);
  assert.equal(cover.measure(directionIn(rivers.country, [9000, 9000]), WORLD_SEED), RIVER_SHORE.reach);
});

test('the bed lies lower than the banks, so water runs in a channel', () => {
  const heightAt = heightOf(VOLUNA_OF_THE_WORLD);
  lines.forEach((line) => line.filter(({ leaves }) => leaves === 0).forEach(({ at, level }) => {
    const bed = heightAt(...directionIn(rivers.country, at), WORLD_SEED);
    assert.ok(bed < level);
  }));
});

test('reeds and stones stand all along the quiet water, and leave most of its width free', () => {
  const kinds = (kind: string) => banks.filter((one) => one.kind === kind);
  assert.ok(kinds('reed').length > 300, `${kinds('reed').length} reeds`);
  kinds('reed').forEach(({ up }) => {
    const { toBank, half } = rivers.riverAt(up, WORLD_SEED)!;
    assert.ok(toBank > -Math.max(0.56, half * 0.5));
  });
});

test('the woods of Voluna plant the reeds, and none stands on a way', () => {
  const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
  const woods = createWoods(planet, { isClear: () => true, pathMetres: () => FAR });
  const { up } = banks.find(({ kind }) => kind === 'reed')!;
  const reeds = woods.plotsNear(up, 20).flatMap((plot) => woods.plotAt(plot, 'low').plants).filter(({ kind }) => kind === 'reed');
  assert.ok(reeds.length > 5, `${reeds.length} reeds`);
  reeds.forEach((reed) => assert.ok(woods.wayMetres(reed.up) > 0));
});

test('stone relief and shores are written only for a planet that has them', () => {
  assert.ok(terrainWgsl({ recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED }).includes('shoreAt('));
  assert.ok(!terrainWgsl({ recipe: FIRST_PLANET, seed: WORLD_SEED }).includes('shoreAt('));
});
