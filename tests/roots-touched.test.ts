/** @central What is built and what grows in stone under the ground, met as it is drawn: the small temple of the far caves, the lanterns beside the ways and every crystal. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, hurried, normalize, scale, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import type { LayeredBody } from '../src/engine/mappings/collision/index.ts';
import { crystalFlesh } from '../src/engine/mesh/crystal/crystal-flesh.ts';
import { crystalField, crystalShapes, ROW_FLOATS } from '../src/engine/mesh/crystal/crystal-field.ts';
import { builtFlesh, feltBuildings } from '../src/engine/mesh/roots/built-flesh.ts';
import { firmGrowth } from '../src/engine/mesh/cave/cave-growth.ts';
import { GROWTH_FLOATS } from '../src/engine/mesh/cave/growth-shapes.ts';
import { plantFlesh } from '../src/engine/mesh/cave/plant-flesh.ts';
import { CAVE_WILD, type FirmPlant } from '../src/engine/world/cave/cave-life.ts';
import { standsAs } from '../src/engine/world/cave/plant-stance.ts';
import { farTemple } from '../src/engine/mesh/roots/far-temple-stones.ts';
import { skinRootsPatiently } from '../src/engine/mesh/roots/root-mesh.ts';
import { sealed } from '../src/engine/mesh/roots/sealed.ts';
import { wayLantern } from '../src/engine/mesh/roots/way-lantern.ts';
import { windowFlesh } from '../src/engine/mesh/roots/window-flesh.ts';
import { WINDOW_FRAME, windowFrame } from '../src/engine/mesh/roots/window-frame.ts';
import { WINDOW_SHAPE } from '../src/engine/world/roots/window-shape.ts';
import { withStones } from '../src/engine/mesh/roots/with-stones.ts';
import { createRoomFlesh } from '../src/engine/mesh/room-flesh.ts';
import { type Caverns, createCaverns, createHighland, createSimulation, type Ground, headingToward, PACES, withHighland } from '../src/engine/physics/index.ts';
import { caveFloorAt, caveSiteNear, caveSpace, FIRST_HOME, layCaveFloorPatiently, layRootGround, planCave, planGallery, PLANET, rootSpace, shapeCave, shapeRoots, wayPoints } from '../src/engine/world/index.ts';
import { FAR_TEMPLE, TEMPLE_COLUMNS, templePosts } from '../src/engine/world/roots/far-temple.ts';
import { crystalClusters } from '../src/engine/world/roots/light-tree.ts';
import { layTrunks } from '../src/engine/world/roots/trunks.ts';

const TICK = 1 / 60;
const temple = farTemple();
const felt = feltBuildings([temple, wayLantern([0, 0, 0])]);
const field = crystalField(crystalClusters());
const crystals = crystalFlesh(field);
const things = builtFlesh({ built: { felt }, crystals: field, windows: new Float32Array(0) });
const space = rootSpace({ foot: scale(normalize([0.3, 0.8, 0.4]), PLANET.radius), inward: [0.2, 0.1, 1] });

const inTheTemple = (x: number, y: number, z: number): Vec3 => {
  const { at, floor, looks: [ahead, aside] } = FAR_TEMPLE;
  return [at[0] + x * aside + z * ahead, floor + y, at[1] - x * ahead + z * aside];
};

test('no hole is left in what the carver left open', () => {
  const solid = sealed(withStones(temple.masonry, [temple.fittings]));
  const edges = new Map<string, number>();
  for (let at = 0; at < solid.triangles.length; at += 3) for (let side = 0; side < 3; side++) {
    const [from, to] = [solid.triangles[at + side]!, solid.triangles[at + ((side + 1) % 3)]!];
    const edge = from < to ? `${from};${to}` : `${to};${from}`;
    edges.set(edge, (edges.get(edge) ?? 0) + (from < to ? 1 : -1));
  }
  const open = [...edges.values()].filter((turn) => turn !== 0).length;
  assert.ok(open < edges.size / 1000, `${open} of ${edges.size} edges are open`);
});

test('the small temple is solid in its stone and free between its columns, under its roof and in its dome', () => {
  const { columns, altar } = FAR_TEMPLE;
  const isSolid = (x: number, y: number, z: number): boolean => things.outside(inTheTemple(x, y, z), 1) < 0;
  for (const [x, z] of TEMPLE_COLUMNS) {
    assert.ok(isSolid(x, 1.5, z), `the column at ${x}, ${z}`);
    for (const [aside, ahead] of [[0.27, 0], [-0.27, 0], [0, 0.27], [0, -0.27]] as const) assert.ok(!isSolid(x + aside, 1.5, z + ahead), `beside the column at ${x}, ${z}`);
  }
  assert.ok(isSolid(0.1, altar.tall / 2, 0.1) && isSolid(2, -1, 2));
  for (const [x, y, z] of [[0, 1.5, 2], [2, 1.5, 0.3], [0, 1.5, columns.row], [0.3, 4.5, 0.3], [4.2, 3.5, 0]] as const) assert.ok(!isSolid(x, y, z), `${[x, y, z].join()} is air`);
});

test('a lantern beside a way is felt from its foot to its hood, and its cage is open', () => {
  const nearby = (x: number, y: number): number => things.outside([x, y, 0.007], 1);
  assert.ok(nearby(0, 0.1) < 0 && nearby(0, 1.2) < 0);
  assert.ok(nearby(0, 2) > 0 && nearby(0.3, 1.2) > 0.1);
});

test('a crystal is felt at the very corners that are drawn', () => {
  const { corners, cornersEach } = crystalShapes();
  const rides = crystalShapes().planes.length / 4 / 12;
  for (let index = 0; index < field.rows.length / ROW_FLOATS; index += 5) {
    const row = [...field.rows.subarray(index * ROW_FLOATS, (index + 1) * ROW_FLOATS)];
    const foot = row.slice(0, 3) as unknown as Vec3;
    const axis = row.slice(4, 7) as unknown as Vec3;
    const [girth, tall, habit, turn] = [row[3]!, row[7]!, row[12]!, row[14]!];
    const level = normalize(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const right = add(scale(level, Math.cos(turn)), scale(cross(axis, level), Math.sin(turn)));
    const alone = crystalFlesh({ rows: Float32Array.from(row), runs: [{ middle: foot, reach: tall, first: 0, count: 1 }] });
    for (let corner = 0; corner < cornersEach; corner++) {
      const [x, y, z, code] = corners.subarray((habit * cornersEach + corner) * 4);
      const over = y! + (code! >= rides ? tall / girth : 0);
      const at = add(foot, scale(add(add(scale(right, x!), scale(axis, over)), scale(cross(right, axis), z!)), girth));
      assert.ok(Math.abs(alone.outside(at, 1)) < 1e-3, `crystal ${index}, corner ${corner}: ${alone.outside(at, 1)}`);
    }
    assert.ok(alone.outside(add(foot, scale(axis, tall / 2)), 1) < -girth / 2);
  }
});

test('a window in the wall of the rift is felt where its stone is drawn, and its opening is hollow to the glass', () => {
  const [at, out, size, stands, rooted] = [[3, -60, 90], [0.6, 0.8], 1.2, 0.5, -0.9] as const;
  const frame = windowFlesh(Float32Array.from([...at, 0, ...out, size, stands, rooted, 1, 1, 0]));
  const placed = (x: number, y: number, metres: number): Vec3 => [at[0] - out[1] * x * size + out[0] * metres, at[1] + y * size, at[2] + out[0] * x * size + out[1] * metres];
  const floats = windowFrame();
  for (let corner = 0; corner < floats.length; corner += WINDOW_FRAME.floats) {
    const [x, y, share, juts] = floats.subarray(corner, corner + 4);
    const metres = stands + (rooted - stands) * share! + juts! * size;
    assert.ok(Math.abs(frame.outside(placed(x!, y!, metres), 1)) < 0.035 * size, `${[x, y, share, juts].join()}: ${frame.outside(placed(x!, y!, metres), 1)}`);
  }
  assert.ok(frame.outside(placed(0, 0.6, stands - WINDOW_SHAPE.glassAt * size + 0.05), 1) > 0);
  assert.ok(frame.outside(placed(0, 0.6, stands - WINDOW_SHAPE.glassAt * size - 0.05), 1) < 0);
});

const cavePlan = planCave();
const caveShape = shapeCave(cavePlan);
const caveFloor = hurried(layCaveFloorPatiently(caveShape));
const caves = caveSpace(caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, mountains: [], rockAt: () => 0, isFree: () => true }), caveShape.bounds);

const grownAt = (plant: Pick<FirmPlant, 'kind' | 'on'> & Partial<FirmPlant>): FirmPlant => ({ at: [0, 0, 0], size: 2, yaw: 1.1, along: [0, 1, 0], depth: 0, phase: 0.37, ...plant });

test('a spire, a shelf of fungus and a lamp are felt where they are drawn, each as its own plant is bent', () => {
  const plants = [grownAt({ kind: 'spire', on: 'floor' }), grownAt({ kind: 'spire', on: 'roof', at: [9, 4, 0], along: [0, -1, 0], phase: 0.9 }), grownAt({ kind: 'bracket', on: 'wall', at: [0, 2, 9], along: [1, 0, 0], phase: 0.6 }), grownAt({ kind: 'lantern', on: 'floor', at: [9, 0, 9] })];
  const flesh = plantFlesh(plants);
  for (const plant of plants) {
    const { data } = firmGrowth(plant.kind, Math.floor(plant.phase * CAVE_WILD.bodies));
    const stands = standsAs(plant);
    for (let corner = 0; corner < data.length; corner += GROWTH_FLOATS * 7) {
      const place = stands([data[corner]!, data[corner + 1]!, data[corner + 2]!]);
      assert.ok(Math.abs(flesh.outside(place, 1)) < 0.005, `${plant.kind}: ${flesh.outside(place, 1)}`);
    }
  }
  assert.ok(flesh.outside(standsAs(plants[0]!)([0, 0.3, 0]), 1) < 0);
  assert.ok(flesh.outside([0.9, 1.5, 0], 0.3) > 0.2, 'the air beside a spire is free');
});

const IN_THE_WAY: Readonly<Record<string, (foot: Vec3) => LayeredBody>> = {
  crystal: (foot) => crystalFlesh(crystalField([{ crystals: [{ foot, toward: [0, 1, 0], tall: 3, girth: 0.3 }], sort: 'quartz', room: 1, light: [1, 1, 1] }])),
  spire: (foot) => plantFlesh([grownAt({ kind: 'spire', on: 'floor', at: foot, size: 2.4 })]),
};

for (const [name, fleshAt] of Object.entries(IN_THE_WAY)) test(`a ${name} in the first caves stands in the way of whoever walks at it, and can be stood beside`, () => {
  const way = wayPoints(cavePlan);
  const [[x, y, z], next] = [way[10]!, way[11]!];
  const long = Math.hypot(next[0] - x, next[2] - z);
  const [alongX, alongZ] = [(next[0] - x) / long, (next[2] - z) / long];
  const [inWayX, inWayZ] = [x + alongX * 2.5, z + alongZ * 2.5];
  const foot: Vec3 = [inWayX, caveFloorAt(caveFloor, inWayX, inWayZ)! - 0.2, inWayZ];
  const inCaves = createRoomFlesh(caves);
  const endsWith = (isFelt: boolean): number => {
    if (isFelt) inCaves.take(fleshAt(foot));
    const caverns = createCaverns(caves, caveShape, planGallery(), () => true, inCaves);
    caverns.open(caveFloor);
    const start = caves.worldOf([x, caveFloorAt(caveFloor, x, z) ?? y, z]);
    const toward = normalize(tangentPart(add(scale(caves.across, alongX), scale(caves.inward, alongZ)), normalize(start)));
    const simulation = createSimulation({ under: () => ({ radius: PLANET.radius }), sea: 0 }, start, toward, undefined, undefined, undefined, undefined, caverns);
    for (let seconds = 0; seconds < 3; seconds += TICK) simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
    const [endX, , endZ] = caves.localOf(simulation.walker().position);
    return (endX - x) * alongX + (endZ - z) * alongZ;
  };
  const [free, held] = [endsWith(false), endsWith(true)];
  assert.ok(free > 3, `without it he walks ${free.toFixed(2)} m`);
  assert.ok(held < 2.3 && held > 1.5, `he is held after ${held.toFixed(2)} m`);
});

const shape = shapeRoots();
const ground = layRootGround(withStones(hurried(skinRootsPatiently(shape)), [temple.footings]));
const standing = createRoomFlesh(space);
standing.take(things);
const highland = createHighland(space, undefined, undefined, undefined, undefined, undefined, {
  holds: (at) => standing.outside(at, 1e-4) < 0, hides: () => false, carries: () => undefined, freeAt: standing.outside, topOver: standing.topOver,
});
highland.open(ground, layTrunks(Float32Array.from(templePosts().flat())));
highland.raise();
const land: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const noCaves: Caverns = {
  open: () => undefined, isOpen: () => false, rests: () => [], attend: () => undefined, leave: () => undefined, holds: () => false, isBeneath: () => false, dripped: () => [], falling: () => undefined,
  withCaves: (bare) => bare, halls: { holds: () => false, under: () => ({ radius: 0 }), waterRadius: 0 }, sight: (open) => open, placeAt: () => undefined,
};

function walked(from: readonly [number, number], to: readonly [number, number], level: number, seconds: number): readonly Vec3[] {
  const start = space.worldOf([from[0], ground.topUnder(from[0], from[1], level, 0.6)!, from[1]]);
  const toward = (at: Vec3): Vec3 => {
    const [x, , z] = space.localOf(at);
    return normalize(tangentPart(add(scale(space.across, to[0] - x), scale(space.inward, to[1] - z)), normalize(at)));
  };
  const simulation = createSimulation(land, start, toward(start), undefined, undefined, undefined, undefined, withHighland(noCaves, highland));
  return Array.from({ length: seconds / TICK }, () => {
    const walker = simulation.walker();
    simulation.step({ forward: PACES.walk, turn: Math.max(-1, Math.min(1, headingToward(walker, toward(walker.position)) * 2)) }, TICK);
    return space.localOf(simulation.walker().position);
  });
}

test('whoever walks into the small temple climbs its steps, passes between its columns and is held by the table', () => {
  const [[fromX, , fromZ], [x, , z]] = [inTheTemple(0, 0, 8), inTheTemple(0, 0, 0)];
  const last = walked([fromX, fromZ], [x, z], FAR_TEMPLE.floor, 9).at(-1)!;
  const away = Math.hypot(last[0] - x, last[2] - z);
  assert.ok(away > FAR_TEMPLE.altar.half && away < 2, `he stands ${away.toFixed(2)} m from the middle`);
  assert.ok(Math.abs(last[1] - FAR_TEMPLE.floor) < 0.06, `${(last[1] - FAR_TEMPLE.floor).toFixed(2)} m over its floor`);
});

test('whoever walks against the crystals round the tree of light goes round or stands, and is never in the stone', () => {
  for (const { crystals: grown } of crystalClusters().slice(0, 6)) {
    const { foot, toward, tall } = grown[0]!;
    const out = normalize([toward[0] + 1e-3, 0, toward[2]]);
    const start = [foot[0] - out[0] * 3, foot[2] - out[2] * 3] as const;
    const path = walked(start, [foot[0], foot[2]], foot[1] + 0.5, 4);
    const deepest = Math.min(...path.map(([x, y, z]) => crystals.outside([x, y + 0.7, z], 1)));
    assert.ok(deepest > -0.06, `${(-deepest).toFixed(2)} m deep in a crystal of ${tall.toFixed(1)} m`);
  }
});
