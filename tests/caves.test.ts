import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caveAirOf } from '../src/app/audio/cave-voice.ts';
import { GALLERY_PIECES } from '../src/app/gallery/pieces.ts';
import { dot, hurried, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createCaverns, createWalker, type Ground, stepWalker } from '../src/engine/physics/index.ts';
import { CAVE_VERTEX_BYTES, mouthMesh } from '../src/engine/mesh/index.ts';
import { CAVE_MOUTH, CAVE_SPACE, caveFloorAt, caveRoofAt, caveShelters, caveSiteNear, caveSpace, CHAMBERS, climateAt, createCaveView, FIRST_HOME, GALLERY, galleryClearance, growCaveLife, layCaveFloorPatiently, planCave, planGallery, PLANET, shapeCave, toOklab, linearOf, wayPoints } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const plan = planCave();
const shape = shapeCave(plan);
const floor = hurried(layCaveFloorPatiently(shape));
const life = growCaveLife(shape, floor);
const gallery = planGallery();
const up = normalize(FIRST_HOME);
const site = caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, isFree: () => true });
const space = caveSpace(site, shape.bounds);
const land: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const caverns = createCaverns(space, shape, gallery);
caverns.open(floor);
const ground = caverns.withCaves(land);
const way = wayPoints(plan);

type Flat = readonly [x: number, z: number];

function walk(start: Vec3, points: readonly Flat[], localOf: (world: Vec3) => readonly [number, number, number], most: number) {
  caverns.attend(start);
  let walker = createWalker(start, space.inward, ground);
  let next = 0;
  let mostDrop = 0;
  let seconds = 0;
  for (; seconds < most && next < points.length; seconds += TICK) {
    caverns.attend(walker.position);
    const [x, , z] = localOf(walker.position);
    while (next < points.length && Math.hypot(points[next]![0] - x, points[next]![1] - z) < 0.9) next += 1;
    if (next >= points.length) break;
    const ahead = normalize([points[next]![0] - x, 0, points[next]![1] - z]);
    const here = normalize(walker.position);
    const forward = normalize(tangentPart([0, 1, 2].map((axis) => space.across[axis]! * ahead[0] + space.inward[axis]! * ahead[2]) as unknown as Vec3, here));
    const before = length(walker.position);
    walker = stepWalker({ ...walker, forward }, { forward: 1.6, turn: 0 }, TICK, ground).state;
    mostDrop = Math.max(mostDrop, before - length(walker.position));
  }
  return { hasArrived: next >= points.length, at: localOf(walker.position), next, mostDrop, seconds };
}

test('the being walks from the snow into the mouth of the caves', () => {
  const start = space.mouthWorldOf([0, 0, -13]);
  const { hasArrived, at } = walk(start, [[0, -8], [0, -3], [0, 0]], space.mouthLocalOf, 40);
  assert.ok(hasArrived, `stopped at ${at.map((metres) => metres.toFixed(2)).join(', ')}`);
});

test('one unbroken way leads on foot from the mouth through every chamber to the white rooms', () => {
  const points = way.slice(1).map(([x, , z]): Flat => [x, z]);
  const { hasArrived, at, next, mostDrop, seconds } = walk(space.worldOf([0, 0, 0.8]), points, space.localOf, 900);
  assert.ok(hasArrived, `stopped at ${at.map((metres) => metres.toFixed(2)).join(', ')} before ${points[next]}`);
  assert.ok(mostDrop < 0.35, `fell ${mostDrop.toFixed(2)} m in one step`);
  assert.ok(seconds > 60 && seconds < 900, `it took ${seconds.toFixed(0)} s`);
});

test('the floor of the way is never steep and has headroom everywhere', () => {
  for (let index = 1; index < way.length; index++) {
    const [a, b] = [way[index - 1]!, way[index]!];
    if (b[2] > plan.gallery[2] - 1 || a[2] < 1) continue;
    const [before, low] = [caveFloorAt(floor, a[0], a[2]), caveFloorAt(floor, b[0], b[2])];
    const metres = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (metres > 0.5) assert.ok(Math.abs(low! - before!) / metres < 0.75, `slope at ${b}`);
    assert.ok(low !== undefined && caveRoofAt(floor, b[0], b[2])! - low > 1.9, `no room at ${b}`);
  }
});

test('moss is sparse but always leads on: from any step of the way the next light is near', () => {
  const torches = life.moss;
  let farthest = 0;
  for (const [x, , z] of way.filter(([, , z]) => z > 4 && z < plan.gallery[2] - 6)) farthest = Math.max(farthest, Math.min(...torches.map(({ at }) => Math.hypot(at[0] - x, at[2] - z))));
  assert.ok(farthest < 15, `${farthest.toFixed(1)} m to the nearest moss`);
  const covered = torches.reduce((sum, { reach }) => sum + Math.PI * reach * reach, 0);
  const walked = way.slice(1).reduce((sum, point, index) => sum + length(sub(point, way[index]!)), 0);
  assert.ok(covered / (walked * 14) < 0.12, `moss covers ${(covered / (walked * 14)).toFixed(3)}`);
});

test('every climate has two places to rest, with a light and somewhere to sit', () => {
  const nooks = plan.places.filter(({ nook }) => nook !== undefined);
  for (let climate = 0; climate < CHAMBERS.length / 2; climate++) assert.equal(nooks.filter(({ nook }) => nook === climate).length, 2);
  for (const { at, radius } of nooks) {
    const inside = (spot: readonly [number, number, number]): boolean => Math.hypot(spot[0] - at[0], spot[2] - at[2]) < radius + 1.5;
    assert.ok(life.plants.some((plant) => plant.kind === 'seat' && inside(plant.at)));
    assert.ok(life.moss.some((moss) => inside(moss.at)));
  }
});

test('no two chambers share a colour or a shape', () => {
  assert.equal(new Set(CHAMBERS.map(({ shape: form }) => form)).size, CHAMBERS.length);
  const labs = CHAMBERS.map(({ inks }) => toOklab(linearOf(inks[1])));
  labs.forEach((lab, index) => labs.slice(index + 1).forEach((other) => assert.ok(length(sub(lab, other)) > 0.05)));
});

test('the white rooms are one connected square maze with one opening and works in reach of the eye', () => {
  const half = (GALLERY.side * GALLERY.cell) / 2;
  const step = 0.4;
  const open: [column: number, row: number][] = [[0, 2]];
  const seen = new Map<string, readonly [number, number]>();
  while (open.length > 0) {
    const [column, row] = open.pop()!;
    const [x, z] = [column * step, row * step];
    const key = `${column},${row}`;
    if (seen.has(key) || Math.abs(x) > half || z < 0.3 || z > 2 * half || galleryClearance(gallery, x, z) < 0.3) continue;
    seen.set(key, [x, z]);
    open.push([column + 1, row], [column - 1, row], [column, row + 1], [column, row - 1]);
  }
  for (let row = 0; row < GALLERY.side; row++) {
    for (let column = 0; column < GALLERY.side; column++) {
      const [x, z] = [(column + 0.5) * GALLERY.cell - half, (row + 0.5) * GALLERY.cell];
      assert.ok([...seen.values()].some(([a, b]) => Math.hypot(a - x, b - z) < 0.6), `room ${column}, ${row} is shut`);
    }
  }
  assert.ok(gallery.slots.length >= 20);
  assert.ok(GALLERY_PIECES.length <= 64);
  assert.ok(gallery.slots.every(({ piece }) => piece < GALLERY_PIECES.length), 'a place on a wall has no work');
  assert.ok(GALLERY_PIECES.every(({ width, height }) => width < GALLERY.cell - 0.6 && height < GALLERY.height - 0.8));
});

test('the wind is shut out of the caves and dies away on the way in, without a jump', () => {
  const shut = (world: Vec3): number => Math.max(...caveShelters(space, shape).map(({ shutAt }) => shutAt(world)));
  assert.equal(shut(space.worldOf([way[40]![0], way[40]![1] + 1, way[40]![2]])), 1);
  assert.equal(shut(space.mouthWorldOf([0, 1, -8])), 0);
  let last = 0;
  for (let z = -8; z <= 1; z += 0.1) {
    const here = shut(z < 0 ? space.mouthWorldOf([0, 1, z]) : space.worldOf([0, 1, z]));
    assert.ok(here >= last - 1e-6 && here - last < 0.12, `${last} to ${here} at ${z.toFixed(1)}`);
    last = here;
  }
  assert.equal(last, 1);
});

test('the caves hang clear of the land and the crossing is a plain step up', () => {
  assert.ok(CAVE_SPACE.radius > PLANET.radius * 4);
  const [near, far] = [space.pair.near, space.pair.far];
  const step = sub(far.origin, near.origin);
  assert.ok(dot(normalize(step), space.up) > 0.999999);
  assert.ok(length(sub(space.mouthLocalOf(space.mouthWorldOf([1, 2, 3])), [1, 2, 3])) < 1e-9);
  assert.ok(length(sub(space.localOf(space.worldOf([31, -20, 90])), [31, -20, 90])) < 1e-6);
  assert.ok(CAVE_MOUTH.arch.width > 6);
  assert.equal(space.holds(scale(up, PLANET.radius)), false);
});

test('the caves sound of their climate, and the white rooms are almost silent', () => {
  const view = createCaveView(space, shape);
  const hall = view.seenFrom(space.worldOf([plan.gallery[0], plan.gallery[1] + 1, plan.gallery[2] + 8]), space.up)!;
  const cave = view.seenFrom(space.worldOf([way[40]![0], way[40]![1] + 1, way[40]![2]]), space.up)!;
  assert.ok(caveAirOf(cave, climateAt)!.hush > 4 * caveAirOf(hall, climateAt)!.hush);
  assert.equal(caveAirOf(hall, climateAt)!.dripsPerSecond, 0);
  assert.equal(caveAirOf(undefined, climateAt), null);
});

test('nothing hangs over the mouth: the outcrop has no lid where its box ends', () => {
  const mesh = mouthMesh(shape, floor, life.moss);
  const metres = new Float32Array(mesh.vertices);
  const stride = CAVE_VERTEX_BYTES / 4;
  let highest = -Infinity;
  for (const corner of mesh.triangles) highest = Math.max(highest, metres[corner * stride + 1]!);
  assert.ok(highest < CAVE_MOUTH.centre[1] + CAVE_MOUTH.reach[1] + CAVE_MOUTH.rough, `the outcrop reaches ${highest.toFixed(1)} m up`);
});
