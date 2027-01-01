/** @central The rivers, falls, paths and bridges of Voluna as a visitor finds them, and as they come out where the rift stands elsewhere. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, normalize, scale } from '../src/engine/math/vec3.ts';
import { RIFT_STREAM_WGSL } from '../src/engine/gpu/shaders/rift-stream.wgsl.ts';
import { riverWgsl } from '../src/engine/gpu/shaders/river.wgsl.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { masonryMesh, timberMesh } from '../src/engine/mesh/bridges/index.ts';
import { LEVEL_STAGE, riverBody, RIVER_MESH, waterBody } from '../src/engine/mesh/river-mesh.ts';
import { BRIDGE_LEVELS, bridgeBetween, isMasonry, levelFor, standsClear } from '../src/engine/world/bridges/index.ts';
import { directionIn, flatIn, listenToRivers, pondsAlong, RIVER_EARS, RIVERS } from '../src/engine/world/rivers/index.ts';
import { clearingsIn } from '../src/engine/world/clearings.ts';
import { heightOf } from '../src/engine/world/planet-recipe.ts';
import { VOLUNA_CLEARINGS, volunaAt } from '../src/engine/world/planets/voluna.ts';
import { RIFT_FRAME } from '../src/engine/world/roots/salar.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { crossingsOf, TRAIL_LOOPS } from '../src/engine/world/trails/index.ts';
import { RIFT_OF_THE_WORLD, VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const MOST_LETTERS = 6000;
const DEEPEST_CUT = 16;
const LANDS = { 'the world': VOLUNA_OF_THE_WORLD, 'another rift': volunaAt(RIFT_FRAME) };
const apart = ([ax, az]: readonly number[], [bx, bz]: readonly number[]): number => Math.hypot(ax! - bx!, az! - bz!);

for (const [name, recipe] of Object.entries(LANDS)) {
  const rivers = recipe.rivers!;
  const trails = recipe.trails!;
  const { lines, falls } = rivers.netOf(WORLD_SEED);
  const web = trails.webOf(WORLD_SEED);
  const bridges = trails.bridgesOf(WORLD_SEED);
  const heightAt = heightOf(recipe);
  const groundAt = (up: readonly [number, number, number]): number => heightAt(...scale(up, recipe.shape.radius), WORLD_SEED);

  test(`${name}: the water never rises and the longest river meets the sea`, () => {
    lines.forEach((line) => line.forEach(({ level }, index) => assert.ok(index === 0 || level <= line[index - 1]!.level + 1e-9, `${level} after ${line[index - 1]?.level}`)));
    const longest = lines.reduce((most, line) => (line.length > most.length ? line : most));
    assert.ok(longest.at(-1)!.level <= recipe.terrain.seaLevel + 0.05);
  });

  test(`${name}: every river springs higher than the next, and each ends in the sea or in another river`, () => {
    lines.slice(1).forEach((line) => {
      const end = line.at(-1)!;
      const meets = lines.some((other) => other !== line && other.some(({ at, half }) => apart(at, end.at) < half + 12));
      assert.ok(meets || end.level <= recipe.terrain.seaLevel + 0.05, `a river ends at ${end.level.toFixed(2)} m`);
    });
    assert.ok(lines.every((line) => line[0]!.level > 35), 'a river springs from low ground');
  });

  test(`${name}: every fall is a leap with a pool that is wider and deeper than the river over it`, () => {
    assert.ok(falls.length >= 3);
    rivers.fallsOf(WORLD_SEED).forEach(({ drop, half, deep, pool }) => {
      assert.ok(drop >= 3);
      assert.ok(pool.half > half && pool.deep > deep, `a fall of ${drop.toFixed(1)} m has no pool`);
    });
  });

  test(`${name}: the bed lies under the water, the banks over it, and no bed is dug like a mine`, () => {
    lines.forEach((line) => line.filter((_, index) => index % 9 === 4 && Math.abs((line[index + 1]?.level ?? 0) - line[index]!.level) < 0.5).forEach(({ at, level, deep }) => {
      const bed = groundAt(directionIn(rivers.country, at));
      assert.ok(bed < level && bed > level - deep - DEEPEST_CUT, `the bed lies at ${bed.toFixed(2)} under water at ${level.toFixed(2)}`);
    }));
  });

  test(`${name}: every path bites its own tail or runs back into itself`, () => {
    assert.ok(web.loops.length >= 5);
    web.loops.forEach(({ line, bitesAt }) => assert.deepEqual(line.at(-1), line[bitesAt]));
  });

  test(`${name}: wherever a path meets water or a rift, a bridge carries it over`, () => {
    const gapAt = (at: readonly [number, number]) => {
      const up = directionIn(rivers.country, at);
      return (rivers.riverAt(up, WORLD_SEED)?.toBank ?? Infinity) < TRAIL_LOOPS.bridge.stands ? up : undefined;
    };
    web.loops.forEach(({ line }) => line.forEach((at) => {
      const up = gapAt(at);
      if (up) assert.ok(bridges.some(({ foot, long }) => distanceBetween(foot, scale(up, Math.hypot(...foot))) < long), `a path wades at ${at.map(Math.round).join(', ')}`);
    }));
    assert.equal(bridges.length, web.crossings.length + 1);
    assert.equal(bridges.at(-1)!.level.name, 'fortress');
  });

  test(`${name}: no shader carries the points of a net, each reads them from their buffer`, () => {
    const written = [rivers.level, trails.metres].map((twin) => twin.wgsl(WORLD_SEED));
    written.forEach((wgsl) => assert.ok(wgsl.length < MOST_LETTERS, `${wgsl.length} letters`));
    assert.ok(rivers.rowsOf(WORLD_SEED).length > lines.flat().length * 8);
    assert.ok(trails.rowsOf(WORLD_SEED).every(Number.isFinite));
  });
}

test('the ants find the same rivers every time', () => {
  const again = volunaAt(RIFT_OF_THE_WORLD);
  assert.deepEqual(again.rivers!.netOf(WORLD_SEED).lines, VOLUNA_OF_THE_WORLD.rivers!.netOf(WORLD_SEED).lines);
});

test('the world has a bridge of every level, and each level is built of far more than the one before', () => {
  const standing = new Set(VOLUNA_OF_THE_WORLD.trails!.bridgesOf(WORLD_SEED).map(({ level: { name } }) => name));
  assert.deepEqual([...standing].toSorted(), BRIDGE_LEVELS.map(({ name }) => name).toSorted());
  const triangles = [6, 13, 24, 55, 330].map((span) => {
    const bridge = bridgeBetween([-span / 2, 4600, 0], [span / 2, 4600, 0], 24);
    assert.equal(bridge.level, levelFor(bridge.long));
    if (!isMasonry(bridge)) return timberMesh(bridge, 1).length / 30;
    const { whole, detail, fine } = masonryMesh(bridge, 1);
    return (whole.length + detail.length + fine.length) / 30;
  });
  triangles.slice(1).forEach((count, index) => assert.ok(count > triangles[index]! * 1.4, `${count} triangles after ${triangles[index]}`));
  assert.ok(triangles.at(-1)! > triangles[0]! * 50);
});

test('the paths lead from clearing to clearing, far more than a path that knew of none would', () => {
  const { shape, rivers, trails } = VOLUNA_OF_THE_WORLD;
  const clearings = clearingsIn(VOLUNA_CLEARINGS, shape.radius);
  const { half } = rivers!.country;
  const openShare = (places: readonly (readonly [number, number])[]): number => places.filter((at) => clearings.measure(directionIn(rivers!.country, at), WORLD_SEED) > 0.5).length / places.length;
  const country = Array.from({ length: 10000 }, (_, index) => [(((index % 100) + 0.5) / 50 - 1) * half, ((Math.floor(index / 100) + 0.5) / 50 - 1) * half] as const);
  const [everywhere, walked] = [country, trails!.webOf(WORLD_SEED).loops.flatMap(({ line }) => line)].map(openShare) as [number, number];
  assert.ok(everywhere > 0.08 && everywhere < 0.3, `clearings open ${(everywhere * 100).toFixed(0)}% of the country`);
  assert.ok(walked > everywhere * 1.5, `${(walked * 100).toFixed(0)}% of the paths against ${(everywhere * 100).toFixed(0)}% of the country`);
});

test('nothing grows into a bridge, and beside it the wood goes on', () => {
  const { trails } = VOLUNA_OF_THE_WORLD;
  trails!.bridgesOf(WORLD_SEED).forEach((bridge) => {
    const { foot, aside, level } = bridge;
    const beside = (metres: number) => normalize([foot[0] + aside[0] * metres, foot[1] + aside[1] * metres, foot[2] + aside[2] * metres]);
    assert.ok(!trails!.isClearOfBridges(beside(level.half + level.beside), 0.5, WORLD_SEED));
    assert.ok(standsClear(bridge, beside(level.half + level.beside + 2), 0.5));
  });
});

test('a crossing begins on the last dry step and ends on the first dry one', () => {
  const line = Array.from({ length: 12 }, (_, index) => [index * 2, 0] as const);
  const crossings = crossingsOf(line, ([x]) => ({ toEdge: Math.abs(x - 11) - 4, along: [0, 1] }));
  assert.deepEqual(crossings, [{ from: [4, 0], to: [18, 0] }]);
});

test('the water of a river is drawn as whole pieces, and falling water has fallen as far as its fall', () => {
  const { corners, triangles, pieces } = riverBody(VOLUNA_OF_THE_WORLD.rivers!, WORLD_SEED);
  assert.ok(corners.every(Number.isFinite));
  assert.equal(pieces.reduce((sum, { count }) => sum + count, 0), triangles.length);
  assert.ok(triangles.every((corner) => corner < corners.length / RIVER_MESH.floats));
  const fallen = corners.reduce((most, value, index) => (index % RIVER_MESH.floats === 10 ? Math.min(most, value) : most), 0);
  const tallest = Math.max(...VOLUNA_OF_THE_WORLD.rivers!.fallsOf(WORLD_SEED).map(({ drop }) => drop));
  assert.ok(Math.abs(fallen + tallest) < 1e-3);
});

test('a river is heard from the nearest water and from both sides of it, and not from far away', () => {
  const { rivers, shape } = VOLUNA_OF_THE_WORLD;
  const ears = listenToRivers([rivers!.running(WORLD_SEED)]);
  const point = rivers!.netOf(WORLD_SEED).lines[0]![40]!;
  const beside = scale(directionIn(rivers!.country, point.at), shape.radius + point.level + 2);
  const heard = ears(beside);
  assert.equal(heard.length, 3);
  assert.ok(distanceBetween(heard[0]!.at, beside) < 4);
  assert.ok(distanceBetween(heard[1]!.at, heard[2]!.at) > RIVER_EARS.besides);
  assert.deepEqual(ears(scale(beside, 1.05)), []);
  assert.ok(flatIn(rivers!.country, normalize(beside)));
});

test('the ground beside a fall is steep but never jumps from one height to another', () => {
  const { rivers, shape } = VOLUNA_OF_THE_WORLD;
  const heightAt = heightOf(VOLUNA_OF_THE_WORLD);
  const { reach, apart: rowsApart, step, steepest } = { reach: 45, apart: 5, step: 0.1, steepest: 6 };
  rivers!.fallsOf(WORLD_SEED).forEach(({ lip }) => {
    const [x, z] = flatIn(rivers!.country, normalize(lip))!;
    const groundAt = (aside: number, on: number): number => heightAt(...scale(directionIn(rivers!.country, [x + aside, z + on]), shape.radius), WORLD_SEED);
    for (let on = -reach; on <= reach; on += rowsApart) {
      const row = Array.from({ length: Math.round((2 * reach) / step) }, (_, index) => groundAt(index * step - reach, on));
      row.slice(1).forEach((height, index) => assert.ok(Math.abs(height - row[index]!) < steepest * step, `${(height - row[index]!).toFixed(2)} m at ${(index * step - reach).toFixed(1)}, ${on}`));
    }
  });
});

test('a river that reaches the sea runs out little by little', () => {
  const { lines } = VOLUNA_OF_THE_WORLD.rivers!.netOf(WORLD_SEED);
  lines.forEach((line) => {
    assert.equal(line.at(-1)!.leaves, 1);
    assert.equal(line[0]!.leaves, 0);
    line.slice(1).forEach(({ leaves }, index) => assert.ok(leaves >= line[index]!.leaves));
  });
});

test('mountains stand near the land of the roots, under the highest ground the card looks for', () => {
  const { rivers, shape } = VOLUNA_OF_THE_WORLD;
  const heightAt = heightOf(VOLUNA_OF_THE_WORLD);
  const { across, reach, near, tall, room } = { across: 180, reach: 2200, near: 900, tall: 100, room: 20 };
  const places = Array.from({ length: across ** 2 }, (_, index) => [(index % across) / (across - 1), Math.floor(index / across) / (across - 1)].map((part) => (part * 2 - 1) * reach) as [number, number]);
  const heights = places.map((at) => ({ far: Math.hypot(...at), height: heightAt(...scale(directionIn(rivers!.country, at), shape.radius), WORLD_SEED) }));
  const highest = (within: number): number => heights.filter(({ far }) => far < within).reduce((most, { height }) => Math.max(most, height), 0);
  assert.ok(highest(near) > tall, `the highest mountain within ${near} m is ${highest(near).toFixed(0)} m`);
  assert.ok(highest(Infinity) < shape.terrainCeiling - room, `${highest(Infinity).toFixed(0)} m under a ceiling of ${shape.terrainCeiling}`);
});

test('no path is painted on the ground under the middle of a bridge', () => {
  const { trails } = VOLUNA_OF_THE_WORLD;
  trails!.bridgesOf(WORLD_SEED).slice(0, -1).forEach(({ foot, long, level }) => {
    const metres = trails!.metres.measure(normalize(foot), WORLD_SEED);
    assert.ok(metres > Math.min(long * 0.2, 2), `paint ${metres.toFixed(1)} m from the middle of a ${level.name} bridge of ${long.toFixed(0)} m`);
  });
});

test('the land has no dry crack: away from the rivers and the great rift the ground is never a wall', () => {
  const { rivers, shape } = VOLUNA_OF_THE_WORLD;
  const heightAt = heightOf(VOLUNA_OF_THE_WORLD);
  const { across, reach, step, wall } = { across: 220, reach: 2200, step: 2, wall: 1.2 };
  const groundAt = (x: number, z: number): number => heightAt(...scale(directionIn(rivers!.country, [x, z]), shape.radius), WORLD_SEED);
  Array.from({ length: across ** 2 }, (_, index) => [index % across, Math.floor(index / across)].map((part) => ((part + 0.5) / across * 2 - 1) * reach) as [number, number]).forEach(([x, z]) => {
    if (rivers!.riverAt(directionIn(rivers!.country, [x, z]), WORLD_SEED)) return;
    const here = groundAt(x, z);
    const steep = Math.hypot(groundAt(x + step, z) - here, groundAt(x, z + step) - here) / step;
    assert.ok(steep < wall, `a wall of ${steep.toFixed(2)} at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  });
});

test('the rivers have carved channels as deep as small rifts, and bridges span them from rim to rim', () => {
  const { rivers, trails } = VOLUNA_OF_THE_WORLD;
  const points = rivers!.netOf(WORLD_SEED).lines.flat();
  const carved = points.filter((point) => point.carved > 0.9).length / points.length;
  assert.ok(carved > 0.15 && carved < 0.6, `${(carved * 100).toFixed(0)}% of the rivers run in a channel`);
  assert.ok(trails!.bridgesOf(WORLD_SEED).slice(0, -1).some(({ long, deep }) => long > 17 && deep > 2.2));
});

test('a river goes round a hill and does not cut through it', () => {
  const { rivers, shape } = VOLUNA_OF_THE_WORLD;
  const before = heightOf({ ...VOLUNA_OF_THE_WORLD, landforms: VOLUNA_OF_THE_WORLD.landforms.filter(({ called }) => called !== rivers!.level.called) });
  const { deepest, deep, longest } = { deepest: 26, deep: 12, longest: 18 };
  rivers!.netOf(WORLD_SEED).lines.forEach((line) => line.reduce((run, { at, level }) => {
    const cut = before(...scale(directionIn(rivers!.country, at), shape.radius), WORLD_SEED) - level;
    assert.ok(cut < deepest, `${cut.toFixed(0)} m deep at ${at.map(Math.round).join(', ')}`);
    assert.ok(run < longest, `a gorge longer than ${longest} points at ${at.map(Math.round).join(', ')}`);
    return cut > deep ? run + 1 : 0;
  }, 0));
});

test('nothing on running water is switched on at an edge: what the net says of it fades in', () => {
  const shaders = [riverWgsl(buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD)), RIFT_STREAM_WGSL];
  for (const shader of shaders) assert.doesNotMatch(shader.slice(shader.indexOf('fn rapidFoam')), /\bstep\([^()]*\b(white|water\.[xyz])\b/);
});

test('water tips into a small step in a curve, and never climbs', () => {
  const at = (index: number, level: number) => ({ at: [index * 2.5, 0] as const, level, half: 2, deep: 0.5, speed: 1, white: 0, leaves: 0, carved: 0 });
  const line = [10, 10, 10, 9.3, 9.3, 9.3].map((level, index) => at(index, level));
  const { corners } = waterBody({ lines: [line] }, LEVEL_STAGE);
  const wide = (RIVER_MESH.across + 1) * RIVER_MESH.floats;
  const rows = Array.from({ length: corners.length / wide }, (_, row) => [corners[row * wide]!, corners[row * wide + 1]!] as const).filter(([x]) => x >= 0);
  const slopes = rows.slice(1).map(([x, y], row) => (y - rows[row]![1]) / (x - rows[row]![0]));
  assert.ok(slopes.every((slope) => slope <= 1e-6));
  const bends = slopes.slice(1).map((slope, index) => Math.abs(slope - slopes[index]!));
  assert.ok(Math.max(...bends) < 0.7 * (0.7 / 2.5), `it bends by ${Math.max(...bends).toFixed(2)}`);
});

test('a river goes round a ridge: the land along it never climbs far above land it has already left', () => {
  const { rivers, landforms, terrain, shape: { radius } } = VOLUNA_OF_THE_WORLD;
  const wild = heightOf({ terrain, landforms: landforms.slice(0, landforms.indexOf(rivers!.level)) });
  rivers!.netOf(WORLD_SEED).lines.forEach((line, river) => {
    let lowest = Infinity;
    const climb = Math.max(...line.map(({ at }) => {
      const height = wild(...scale(directionIn(rivers!.country, at), radius), WORLD_SEED);
      lowest = Math.min(lowest, height);
      return height - lowest;
    }));
    assert.ok(climb < 6, `river ${river} cuts through ${climb} m`);
  });
});

test('a hollow with a shore all round fills to one level below its brim, and an open slope holds no pond', () => {
  const line = Array.from({ length: 40 }, (_, index) => [index * RIVERS.pointMetres, 0] as const);
  const bowl = ([x, z]: readonly [number, number]): number => 10 - 0.01 * x - 4 * Math.exp(-(((x - 100) / 30) ** 2)) + (z / 12) ** 2;
  const slope = ([x, z]: readonly [number, number]): number => 10 - 0.05 * x - 0.2 * z;
  const pondsOn = (heightAt: typeof bowl) => pondsAlong(line, line.map(heightAt), { heightAt }).filter((pond) => pond !== undefined);
  const ponds = pondsOn(bowl);
  assert.ok(ponds.length > 4);
  assert.equal(new Set(ponds.map(({ level }) => level)).size, 1);
  assert.ok(ponds.every(({ level, half, deep }) => level < 9.5 && half > 1 && deep > 0));
  assert.equal(pondsOn(slope).length, 0);
});
