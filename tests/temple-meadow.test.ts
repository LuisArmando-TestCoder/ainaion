/** @central The floors of the temple are prairie. These tests hold that grass and flowers grow on every floor the feet find there, at the very height of the feet, and never through a step, a wall, an altar or a cushion; that the shaders are handed the same list; that no walked floor is left as bare boards or bricks; and that the flowers are many kinds, thicker than on the open land, and still within their budget. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { templeShell } from '../src/engine/mesh/temple-shell.ts';
import { courtMasses } from '../src/engine/mesh/temple-courts.ts';
import { hallWork } from '../src/engine/mesh/temple-hall.ts';
import { matterOf, WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { WILDFLOWER_MESHES } from '../src/engine/mesh/wildflower-mesh.ts';
import { packBeds } from '../src/engine/gpu/shaders/temple-bed.wgsl.ts';
import { roomForFlowers } from '../src/engine/gpu/shaders/wildflower.wgsl.ts';
import { withMeadowFloors } from '../src/engine/physics/index.ts';
import { dot, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { PURE } from '../src/engine/world/ground-kind.ts';
import { linearOf, toneOf } from '../src/engine/world/colour.ts';
import { scatteredShare } from '../src/engine/world/grass-field.ts';
import { bedUnder, buildPlanet, floorShapesOf, fromShrine, isOnMeadow, PLANET, SHRINE, TEMPLE, TEMPLE_FIELD, TEMPLE_FLOWER_STAGES, TEMPLE_FLOWERS, TEMPLE_FLOWERS_NEAR, TEMPLE_GRASS, TEMPLE_MEADOW, templeLayoutOf, templeOn, templePlace, templeTopAt, WORLD_SEED } from '../src/engine/world/index.ts';
import { FEWEST_PETALS, FLOWERS_NEAR, MOST_PETALS, WILDFLOWER_FIELD, WILDFLOWERS } from '../src/engine/world/wildflowers.ts';
import type { GiantSkin } from '../src/engine/mesh/giant-statue.ts';

const temple = templeOn(buildPlanet(WORLD_SEED))!;
const { shrine } = temple;
const inHall = (front: number, side: number, height = 0): Vec3 => normalize(fromShrine(shrine, [front, height, side]));
const inCourts = (ahead: number, aside: number): Vec3 => normalize(templePlace(temple, [ahead, 0, aside]));
const range = (from: number, to: number, step: number): readonly number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);
const grid = (x: readonly [number, number], z: readonly [number, number], step: number): readonly (readonly [number, number])[] => range(...x, step).flatMap((a) => range(...z, step).map((b) => [a, b] as const));
const fromCourtsAt = (at: Vec3): Vec3 => [0, 1, 2].map((axis) => temple.foot[axis]! + temple.ahead[axis]! * at[0] + temple.up[axis]! * at[1] + temple.aside[axis]! * at[2]) as unknown as Vec3;
const FLOOR_CHORES = 5;
const { hall } = SHRINE;

test('the hall is meadow from wall to wall, except where something stands', () => {
  const spots = grid([-hall.front + 0.4, hall.front - 0.4], [-hall.side + 0.4, hall.side - 0.4], 0.3);
  const free = spots.filter(([front, side]) => Math.abs(templeTopAt(temple, inHall(front, side)) * dot(inHall(front, side), shrine.up) - length(shrine.floor)) < 0.02);
  const grown = free.filter(([front, side]) => bedUnder(temple, inHall(front, side)));
  assert.ok(free.length > 2000 && grown.length > free.length * 0.96, `${grown.length} of ${free.length}`);
});

test('the meadow lies at the height of the feet, and only near a rail or a thing that stands there do the feet find something higher', () => {
  const spots = grid([-46.93, 52], [-56.93, 57], 0.7);
  const feet = (direction: Vec3): number => templeTopAt(temple, direction);
  let grown = 0;
  for (const [ahead, aside] of spots) {
    const direction = inCourts(ahead, aside);
    const bed = bedUnder(temple, direction);
    if (!bed) continue;
    grown += 1;
    assert.ok(bed.radius <= feet(direction) + 0.03, `grass floats at ${ahead}, ${aside}`);
    const around = grid([-0.9, 0.9], [-0.9, 0.9], 0.45).some(([a, b]) => Math.abs(feet(inCourts(ahead + a, aside + b)) - bed.radius) < 0.06);
    assert.ok(around, `grass inside something at ${ahead}, ${aside}`);
  }
  assert.ok(grown > spots.length * 0.4, `${grown} of ${spots.length}`);
});

test('nothing grows through the altar, a cushion, a column, a wall, a step or the gravel round the tree', () => {
  const { altar, cushions, column, flight, plinth } = SHRINE;
  const indoors = [[altar.front, altar.side], ...cushions.hall, [column.front, column.side], [-hall.front - 0.3, 2], [0, hall.side + 0.3], [-4, (flight.inner + flight.outer) / 2], [plinth.front + 0.2, 0]] as const;
  for (const [front, side] of indoors) assert.equal(bedUnder(temple, inHall(front, side)), undefined, `hall ${front}, ${side}`);
  for (const [ahead, aside] of [[0, 0], [TEMPLE.court.to + 1, 0], [TEMPLE.pagoda.at[0], TEMPLE.pagoda.at[1]], [TEMPLE.lamps[0]![0], TEMPLE.lamps[0]![1]]] as const) assert.equal(bedUnder(temple, inCourts(ahead, aside)), undefined, `courts ${ahead}, ${aside}`);
  for (const [front, side] of cushions.gallery) assert.equal(bedUnder(temple, inHall(front, side, SHRINE.gallery.level), 1), undefined);
});

test('the gallery is a second storey of the same meadow, and its well stays open', () => {
  const upstairs = bedUnder(temple, inHall(8.2, 3), 1);
  assert.ok(upstairs && Math.abs(upstairs.radius * dot(inHall(8.2, 3), shrine.up) - length(shrine.floor) - SHRINE.gallery.level) < 0.01);
  assert.ok(bedUnder(temple, inHall(8.2, 3)));
  assert.equal(bedUnder(temple, inHall(0, 0.5), 1), undefined);
});

test('grass is short beside a cushion and whole in the open', () => {
  const [front, side] = SHRINE.cushions.hall[0]!;
  const beside = bedUnder(temple, inHall(front, side + SHRINE.cushion.reach + 0.08))!;
  const open = bedUnder(temple, inHall(4, 6.5))!;
  assert.ok(beside.lush < 0.5 && open.lush === 1, `${beside.lush} and ${open.lush}`);
});

test('the feet hear grass in the hall and upstairs, and what was there before on the gravel', () => {
  const land = withMeadowFloors(temple, { under: () => ({ radius: 0 }), mixAt: () => PURE.rock });
  assert.equal(land.mixAt!(inHall(4, 6.5)), PURE.grass);
  assert.equal(land.mixAt!(inCourts(0, 0)), PURE.rock);
  assert.ok(isOnMeadow(temple, fromShrine(shrine, [8.2, SHRINE.gallery.level, 3])));
  assert.ok(!isOnMeadow(temple, fromShrine(shrine, [0, SHRINE.gallery.level, 0.5])));
});

test('the graphics card is handed every shape of the list', () => {
  assert.ok(floorShapesOf(temple).length <= TEMPLE_MEADOW.mostShapes);
  assert.equal(packBeds(temple).length, 24 + 12 * floorShapesOf(temple).length);
});

test('no floor that one walks on is left as boards or bricks', () => {
  const work = hallWork({} as GiantSkin);
  work.chores.slice(0, FLOOR_CHORES).forEach((chore) => chore());
  const fromHall = (at: Vec3): Vec3 => normalize(fromShrine(shrine, at));
  const fromCourts = (at: Vec3): Vec3 => normalize(fromCourtsAt(at));
  for (const [name, data, worldOf] of [['hall', work.finished(), fromHall], ['shell', templeShell(), fromHall], ['courts', courtMasses(temple), fromCourts]] as const) {
    let meadow = 0;
    for (let at = 0; at < data.length; at += 3 * WORK_VERTEX_FLOATS) {
      if (data[at + 4]! < 0.98) continue;
      const corners = [0, 1, 2].map((corner) => Array.from(data.subarray(at + corner * WORK_VERTEX_FLOATS, at + corner * WORK_VERTEX_FLOATS + 3)) as unknown as Vec3);
      const middle = [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis]! / 3, 0)) as unknown as Vec3;
      const matter = matterOf(data[at + 9]!);
      if (matter === 'meadow') meadow += 1;
      if (matter !== 'planks' && matter !== 'wood' && matter !== 'brick') continue;
      const direction = worldOf(middle);
      const radius = length(name === 'courts' ? fromCourtsAt(middle) : fromShrine(shrine, middle));
      for (const storey of [0, 1]) assert.ok(Math.abs((bedUnder(temple, direction, storey)?.radius ?? 0) - radius) > 0.02, `${name}: ${matter} at ${middle.map((value) => value.toFixed(1)).join(', ')}`);
    }
    assert.ok(meadow > 0, name);
  }
});

const thickest = TEMPLE_FIELD.densest / TEMPLE_FLOWERS_NEAR.spacing ** 2;
const showing = (away: number): number => Math.min((TEMPLE_FIELD.revealed.within / Math.max(away, TEMPLE_FIELD.revealed.within)) ** TEMPLE_FIELD.revealed.falls * TEMPLE_FIELD.revealed.fadesOver, 1);
const standing = (from: number, to: number): number => range(from, to - 0.25, 0.25).reduce((sum, away) => sum + 2 * Math.PI * (away + 0.125) * 0.25 * showing(away) * thickest, 0);

test('the flowers stand many times thicker than on the open land, in more kinds, every one of them buildable', () => {
  assert.ok(thickest > 20 * (WILDFLOWER_FIELD.densest / FLOWERS_NEAR.spacing ** 2));
  assert.ok(TEMPLE_FLOWERS.length >= 2 * WILDFLOWERS.length && new Set(TEMPLE_FLOWERS.map(({ name }) => name)).size === TEMPLE_FLOWERS.length);
  for (const { name, form, petals, layers, stem } of TEMPLE_FLOWERS) {
    assert.ok(petals * layers <= MOST_PETALS && (form !== 'open' || petals <= FEWEST_PETALS || layers <= 2) && stem[0] < stem[1], name);
  }
  const tones = TEMPLE_FLOWERS.map(({ petal }) => toneOf(linearOf(petal)));
  const sixths = new Set(tones.filter(({ chroma }) => chroma > 0.05).map(({ hue }) => Math.floor((((hue % 360) + 360) % 360) / 60)));
  assert.ok(sixths.size >= 4 && tones.some(({ chroma }) => chroma < 0.03), `${sixths.size} sixths of the wheel`);
});

test('the flowers of every stage fit their budget even where they grow thickest all around', () => {
  const { bloom, simple, blot } = TEMPLE_FLOWER_STAGES;
  const costs = { bloom: standing(0, bloom.within) * WILDFLOWER_MESHES.bloom.indices.length, simple: standing(bloom.within, simple.within) * WILDFLOWER_MESHES.simple.indices.length, blot: standing(simple.within, blot.within) * WILDFLOWER_MESHES.blot.indices.length };
  for (const name of ['bloom', 'simple', 'blot'] as const) assert.ok(costs[name] <= TEMPLE_FLOWER_STAGES[name].mostCorners, `${name}: ${Math.round(costs[name])} corners`);
});

test('there is room for everything that grows round whoever stands anywhere in the temple, on both storeys at once', () => {
  const step = 0.5;
  const beds = grid([-48, 53], [-58, 58], step).flatMap(([ahead, aside]) => [0, 1].flatMap((storey) => {
    const direction = inCourts(ahead, aside);
    const bed = bedUnder(temple, direction, storey);
    return bed ? [scale(direction, bed.radius)] : [];
  }));
  const walkers = [inHall(4, 6.5), inHall(8, 0), inHall(-2, 0.5), inCourts(-8, -14), inCourts(25, 9)].map((direction) => scale(direction, bedUnder(temple, direction)!.radius));
  const most = (reach: number, share: (away: number) => number): number => Math.max(...walkers.map((walker) => beds.reduce((sum, bed) => {
    const away = Math.hypot(bed[0] - walker[0], bed[1] - walker[1], bed[2] - walker[2]);
    return away < reach ? sum + share(away) * step * step : sum;
  }, 0)));
  for (const layer of TEMPLE_GRASS) {
    const layout = templeLayoutOf(layer, PLANET.radius);
    const needed = most(layout.reachMetres, (away) => (away < layout.innerMetres ? 0 : scatteredShare(layout, away))) / layer.spacing ** 2;
    assert.ok(needed < layout.maxBlades, `${layer.name}: ${Math.round(needed)} of ${layout.maxBlades}`);
  }
  const flowers = templeLayoutOf(TEMPLE_FLOWERS_NEAR, PLANET.radius);
  const needed = most(flowers.reachMetres, (away) => showing(Math.max(away - flowers.snapMetres * Math.SQRT2, 0))) * thickest;
  assert.ok(needed < roomForFlowers(flowers, TEMPLE_FIELD), `flowers: ${Math.round(needed)} of ${roomForFlowers(flowers, TEMPLE_FIELD)}`);
});
