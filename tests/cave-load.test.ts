import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, hurried } from '../src/engine/math/index.ts';
import { buffersOf, CAVE_VERTEX_BYTES, caveGrowths, creatureBody, GROWTH_FLOATS, loadCavePatiently, MEDUSA_BODIES, metresToRun, shareCorners } from '../src/engine/mesh/index.ts';
import { CAVES_SEEN } from '../src/engine/gpu/index.ts';
import { CAVE_LIGHT } from '../src/engine/gpu/shaders/cave-light.wgsl.ts';
import { CAVE_MESH } from '../src/engine/mesh/cave/cave-mesh.ts';
import { CHAMBERS, CREATURE_KINDS, growCaveLife, layCaveFloorPatiently, lightOf, planCave, shapeCave, wayPoints } from '../src/engine/world/index.ts';

const BUDGET = { megabytes: 25, triangles: 750000, nearRock: 330000, nearLife: 380000 } as const;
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
    const creatures = load.creatures.runs.filter(({ centre, radius }) => near(centre, radius, CAVES_SEEN.creatures)).reduce((sum, run) => sum + (run.count * creatureBody(growths, CREATURE_KINDS[run.kind]!, metresToRun(run, eye)).count) / 3, 0);
    assert.ok(rock < BUDGET.nearRock, `${rock} triangles of rock around ${x.toFixed(0)}, ${z.toFixed(0)}`);
    assert.ok(plants + creatures < BUDGET.nearLife, `${plants + creatures} triangles of life around ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('looking up beside the book, the medusas of the tall cave are drawn in few triangles, before and after it is taken', () => {
  const { at } = planCave().places.at(-1)!;
  const tower = load.creatures.runs.filter(({ kind, centre }) => CREATURE_KINDS[kind] === 'jelly' && centre[0] === at[0] && centre[2] === at[2]);
  assert.ok(tower.reduce((sum, { count }) => sum + count, 0) > 50);
  for (const [x, z] of [[0, 0], [-5, -8], [6, 4], [0, 9]] as const) {
    const eye = [at[0] + x, at[1] + 1.7, at[2] + z] as const;
    const triangles = tower.reduce((sum, run) => sum + (run.count * creatureBody(growths, 'jelly', metresToRun(run, eye)).count) / 3, 0);
    assert.ok(triangles < 32000, `${triangles} triangles of medusas from ${x}, ${z}`);
  }
});

test('the simpler bodies of the medusas keep their outline within two pixels, and each is much lighter than the one before', () => {
  const PIXELS_A_RADIAN = 1080 / (2 * Math.tan((50 / 2) * (Math.PI / 180)));
  MEDUSA_BODIES.slice(1).forEach(({ from, sides }, index) => {
    const gap = 0.385 * 1.6 * (1 - Math.cos(Math.PI / sides));
    assert.ok((gap / from) * PIXELS_A_RADIAN < 2.2, `${((gap / from) * PIXELS_A_RADIAN).toFixed(1)} pixels are cut off at ${from} m`);
    const { first, count } = growths.medusas[index + 1]!;
    const inside = Array.from({ length: count }, (_, corner) => growths.vertices.subarray((first + corner) * GROWTH_FLOATS, (first + corner + 1) * GROWTH_FLOATS)).filter(([x, y, z]) => Math.abs(y! - 0.03) < 1e-6 && Math.abs(Math.hypot(x!, z!) - 0.31) < 0.02);
    assert.ok(inside.length > 0 && inside.every((corner) => corner[6]! < 0.3), 'from below a medusa is a bright rim around a dark hollow');
    assert.ok(growths.medusas[index + 1]!.count < growths.medusas[index]!.count * 0.65);
  });
});

test('plants and creatures share their corners without changing one, and a medusa has far fewer corners than triangles have', () => {
  const { vertices, indices } = shareCorners(growths.vertices, GROWTH_FLOATS);
  assert.equal(indices.length, growths.vertices.length / GROWTH_FLOATS);
  assert.ok(indices.every((own, corner) => {
    for (let part = 0; part < GROWTH_FLOATS; part++) if (vertices[own * GROWTH_FLOATS + part] !== growths.vertices[corner * GROWTH_FLOATS + part]) return false;
    return true;
  }));
  for (const { first, count } of growths.medusas) assert.ok(new Set(indices.subarray(first, first + count)).size < count * 0.4);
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
    const isLitForReading = climate === 'painted';
    assert.ok(black / all > (isFullOfMoss || isLitForReading ? 0.25 : 0.38), `only ${((100 * black) / all).toFixed(0)}% of the ${name} is dark`);
    const isLeftDark = climate === 'mossy';
    assert.ok((isLeftDark || bright / all > 0.01) && bright / all < (isFullOfMoss ? 0.4 : 0.2), `${((100 * bright) / all).toFixed(0)}% of the ${name} is bright`);
  });
  assert.ok(CAVE_LIGHT.ambient < 0.002 && CAVE_LIGHT.glowTone < 0.06);
});

test('the first cave has no white light, and nothing is lit on its ceiling', () => {
  const [first] = CHAMBERS;
  const [red, green, blue] = lightOf(first!);
  assert.ok(Math.max(red, blue) < 0.5 * green, 'its light is as green as its moss');
  const shape = shapeCave(planCave());
  const { places } = shape.plan;
  const { moss } = growCaveLife(shape, hurried(layCaveFloorPatiently(shape)));
  const lamps = moss.filter(({ at, depth }) => depth === 0 && Math.hypot(at[0] - places[0]!.at[0], at[2] - places[0]!.at[2]) < first!.long);
  assert.ok(lamps.length > 10);
  for (const { at } of lamps) assert.ok(at[1] - places[0]!.at[1] < first!.height * 0.6, `a lamp hangs ${(at[1] - places[0]!.at[1]).toFixed(1)} m up`);
});
