import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, hurried } from '../src/engine/math/index.ts';
import { buffersOf, CAVE_VERTEX_BYTES, caveGrowths, loadCavePatiently } from '../src/engine/mesh/index.ts';
import { CAVES_SEEN } from '../src/engine/gpu/index.ts';
import { CAVE_LIGHT } from '../src/engine/gpu/shaders/cave-common.wgsl.ts';
import { CAVE_MESH } from '../src/engine/mesh/cave/cave-mesh.ts';
import { CHAMBERS, CREATURE_KINDS, growCaveLife, layCaveFloorPatiently, planCave, shapeCave, wayPoints } from '../src/engine/world/index.ts';

const BUDGET = { megabytes: 20, triangles: 750000, nearRock: 330000, nearLife: 380000 } as const;
const load = hurried(loadCavePatiently());
const growths = caveGrowths();

test('the caves fit their budget of memory and are handed over without copying', () => {
  const bytes = buffersOf(load).reduce((sum, { byteLength }) => sum + byteLength, 0);
  assert.ok(bytes / 2 ** 20 < BUDGET.megabytes, `${(bytes / 2 ** 20).toFixed(1)} MB`);
  assert.ok(load.rock.triangles.length / 3 < BUDGET.triangles);
  assert.equal(load.rock.vertices.byteLength % CAVE_VERTEX_BYTES, 0);
  assert.equal(new Set(buffersOf(load)).size, buffersOf(load).length);
});

test('from anywhere on the way what stands near enough to be drawn stays small', () => {
  for (const [x, y, z] of wayPoints(planCave()).filter((_, index) => index % 6 === 0)) {
    const eye = [x, y + 1.6, z] as const;
    const near = (centre: readonly [number, number, number], radius: number, within: number): boolean => distanceBetween(centre, eye) - radius < within;
    const rock = load.rock.tiles.filter(({ centre, radius }) => near(centre, radius, CAVES_SEEN.rock)).reduce((sum, { count }) => sum + count / 3, 0);
    const plants = load.plants.runs
      .filter(({ kind, centre, radius }) => near(centre, radius, growths.afar[kind] ? CAVES_SEEN.crowds : CAVES_SEEN.plants))
      .reduce((sum, { kind, centre, radius, count }) => sum + (count * ((!near(centre, radius, CAVES_SEEN.coarseFrom) && growths.afar[kind]) || growths.plants[kind]!).count) / 3, 0);
    const creatures = load.creatures.runs.filter(({ centre, radius }) => near(centre, radius, CAVES_SEEN.creatures)).reduce((sum, { kind, count }) => sum + (count * growths.creatures[CREATURE_KINDS[kind]!].count) / 3, 0);
    assert.ok(rock < BUDGET.nearRock, `${rock} triangles of rock around ${x.toFixed(0)}, ${z.toFixed(0)}`);
    assert.ok(plants + creatures < BUDGET.nearLife, `${plants + creatures} triangles of life around ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('what lives in the caves is gathered in balls small enough to leave the picture when he looks away', () => {
  const WIDEST = 18;
  for (const { kind, centre, radius } of load.creatures.runs) assert.ok(radius < WIDEST, `${CREATURE_KINDS[kind]} around ${centre.map((metres) => metres.toFixed(0)).join()} reach ${radius.toFixed(1)} m`);
});

test('every corner of the rock is a real place with a real direction', () => {
  const metres = new Float32Array(load.rock.vertices);
  const signed = new Int8Array(load.rock.vertices);
  for (let at = 0; at < load.rock.vertices.byteLength; at += CAVE_VERTEX_BYTES * 7) {
    assert.ok([0, 1, 2].every((axis) => Number.isFinite(metres[at / 4 + axis]!)));
  }
  for (const { first, count, baseVertex } of load.rock.tiles) {
    for (let index = first; index < first + count; index += 31) {
      const at = (load.rock.triangles[index]! + baseVertex) * CAVE_VERTEX_BYTES + 12;
      assert.ok(Math.hypot(signed[at]!, signed[at + 1]!, signed[at + 2]!) > 100);
    }
  }
});

test('the caves come out the same every time', () => {
  const life = (): string => {
    const shape = shapeCave(planCave());
    return JSON.stringify(growCaveLife(shape, hurried(layCaveFloorPatiently(shape))));
  };
  assert.equal(life(), life());
  assert.deepEqual(planCave(), planCave());
});

test('a cave is dark: most rock lies in black, only what stands by something that glows is lit, and no light comes from nowhere', () => {
  const bytes = new Uint8Array(load.rock.vertices);
  const rock = CHAMBERS.map(() => ({ all: 0, black: 0, bright: 0 }));
  for (let at = 0; at < bytes.length; at += CAVE_VERTEX_BYTES) {
    const depth = (bytes[at + 20]! / 255) * (CHAMBERS.length - 1);
    const chamber = Math.round(depth);
    if (Math.abs(depth - chamber) > 0.05 || bytes[at + 19]! > 0 || bytes[at + 22]! > 0) continue;
    const level = (Math.max(bytes[at + 16]!, bytes[at + 17]!, bytes[at + 18]!) / 255) ** 2 * CAVE_MESH.lightScale * CAVE_LIGHT.gain;
    const lit = (level * level) / (level + CAVE_LIGHT.dark * (1 + CHAMBERS[chamber]!.bright * CAVE_LIGHT.darkOnPale));
    const seen = rock[chamber]!;
    seen.all++;
    if (lit < 0.03) seen.black++;
    if (lit > 0.3) seen.bright++;
  }
  rock.forEach(({ all, black, bright }, chamber) => {
    const { name, climate } = CHAMBERS[chamber]!;
    const isFullOfMoss = climate === 'thorns';
    assert.ok(black / all > (isFullOfMoss ? 0.25 : 0.38), `only ${((100 * black) / all).toFixed(0)}% of the ${name} is dark`);
    assert.ok(bright / all > 0.01 && bright / all < (isFullOfMoss ? 0.4 : 0.2), `${((100 * bright) / all).toFixed(0)}% of the ${name} is bright`);
  });
  assert.ok(CAVE_LIGHT.ambient < 0.002 && CAVE_LIGHT.glowTone < 0.06);
});
