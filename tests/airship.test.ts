/** @central The airship, held to what it promises: whoever comes up the ramp can walk through every storey to the great window in the nose, every outlook stands on a floor with room over the head, nothing in its meshes is without a number, no two of its faces lie in one plane and flicker, the room it says is clear holds nothing, one name stands for one shape, a coarser level is a cheaper one, and its shade falls on the land beneath it and nowhere else. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { add, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { hullMesh, noseMesh, podMesh, promenadeMesh } from '../src/engine/mesh/airship/airship-hull-mesh.ts';
import { meshOf } from '../src/engine/mesh/airship/airship-pieces-mesh.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { aboard, AIRSHIP, airshipIn, airshipSpans, ashore, createLift, liftPlan, type Place, ROOM_PLACES, standsOf } from '../src/engine/world/airship/index.ts';
import { partLevels } from '../src/engine/world/parts/index.ts';
import { type Face, sharedPlanes } from './faces-that-share-a-plane.ts';

const RADIUS = 4767;
const SEED = 7;
const STEP_UP = 0.55;
const HEAD = 1.9;
const moorings = airshipIn({ radius: RADIUS, heightAt: () => 100, seenFrom: [0, 1, 0], looksAt: [0, 0, 1] });

const WAY: readonly (readonly [number, number])[] = [[-400, 0], [450, 0], [455, 14], [312, 14], [312, 52], [72, 52], [72, 20], [24, 20], [24, 52], [-20, 52], [-20, 78], [96, 78], [120, 78], [120, 60], [180, 56], [212, 56], [212, 78], [336, 78], [350, 78], [350, 72], [350, 52], [340, 52], [340, 30], [560, 30], [590, 0], [950, 0]];

test('one can walk from the ramp to the nose', () => {
  const spansAt = airshipSpans(AIRSHIP);
  let height = AIRSHIP.halls.arcade.floor - 208 * AIRSHIP.ramp.falls;
  WAY.slice(1).forEach(([x1, z1], leg) => {
    const [x0, z0] = WAY[leg]!;
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
    for (let step = 1; step <= steps; step++) {
      const [x, z] = [x0 + ((x1 - x0) * step) / steps, z0 + ((z1 - z0) * step) / steps];
      const spans = spansAt(x, z);
      const top = spans.findLast(({ low }) => low < height + 0.3)?.top ?? -Infinity;
      const roof = spans.find(({ low }) => low > top + 0.01)?.low ?? Infinity;
      assert.ok(Math.abs(top - height) < STEP_UP && roof - top > HEAD, `at ${x.toFixed(1)}, ${z.toFixed(1)}: from ${height.toFixed(2)} to ${top.toFixed(2)} under ${roof.toFixed(2)}`);
      height = top;
    }
  });
  assert.ok(Math.abs(height - AIRSHIP.halls.terrace.floor) < STEP_UP);
});

test('every outlook aboard stands on a floor', () => {
  const ground = moorings.groundOf(SEED);
  for (const { up, above } of Object.values(moorings.roomsOf(SEED)).filter(({ isAloft }) => isAloft)) {
    const feet = RADIUS + above!;
    const over = feet - ground.topUnder(up, feet, 0.3);
    assert.ok(over >= 0 && over < 2 && !ground.holds(scale(up, feet)) && ground.roofOver(scale(up, feet), 0.3) - feet > HEAD);
  }
});

test('no corner of its pieces is without a number', () => {
  const shapes = new Map(standsOf(AIRSHIP).flatMap(({ name, pieces }) => [[name, pieces.filter(({ form }) => form !== 'block')] as const, ...pieces.flatMap((piece) => (piece.form === 'block' ? [[`block ${piece.name}`, piece.pieces] as const] : []))]));
  for (const [name, pieces] of shapes) for (const level of partLevels) {
    const { solid, veiled } = meshOf(pieces, level);
    assert.ok([solid.whole, solid.detail, solid.fine, veiled].every((mesh) => mesh.every(Number.isFinite)), name);
  }
});

test('its shade falls on the land beneath it and nowhere else', () => {
  const ship = moorings.airshipOf(SEED);
  const land = (up: Vec3): Vec3 => scale(normalize(up), RADIUS);
  assert.ok(moorings.sunPast(land(ship.up), ship.up, SEED) < 0.1);
  assert.equal(moorings.sunPast(land(ship.ahead), ship.up, SEED), 1);
  assert.ok(length(land(ship.up)) < ship.radius);
});

function facesOf(mesh: Float32Array, at: Place, name: string): readonly Face[] {
  const corner = (from: number): Vec3 => add([mesh[from]!, mesh[from + 1]!, mesh[from + 2]!], at);
  return Array.from({ length: mesh.length / (3 * WORK_VERTEX_FLOATS) }, (_, index): Face => {
    const from = index * 3 * WORK_VERTEX_FLOATS;
    return { corners: [corner(from), corner(from + WORK_VERTEX_FLOATS), corner(from + 2 * WORK_VERTEX_FLOATS)], outward: [mesh[from + 3]!, mesh[from + 4]!, mesh[from + 5]!], look: `${name} ${mesh[from + 6]} ${mesh[from + 9]!.toFixed(3)}` };
  });
}

test('one name stands for one shape', () => {
  const shapes = new Map<string, string>();
  for (const { name, pieces } of standsOf(AIRSHIP)) {
    const shape = JSON.stringify(pieces);
    assert.equal(shapes.get(name) ?? shape, shape, `two shapes are called ${name}, and the meshes are kept by name`);
    shapes.set(name, shape);
  }
});

test('no two faces of different looks lie in one plane', () => {
  const kinds = new Map(standsOf(AIRSHIP).map(({ name, pieces }) => [name, pieces] as const));
  const laid = new Map([...kinds].map(([name, pieces]) => [name, meshOf(pieces, partLevels[1])] as const));
  const faces = standsOf(AIRSHIP).flatMap(({ name, at }) => {
    const { solid, veiled } = laid.get(name)!;
    return [solid.whole, solid.detail, veiled].flatMap((mesh) => facesOf(mesh, at, name));
  });
  const shared = sharedPlanes([...faces, ...facesOf(promenadeMesh(AIRSHIP), [0, 0, 0], 'promenade'), ...facesOf(noseMesh(AIRSHIP), [0, 0, 0], 'nose')]);
  assert.deepEqual(shared.slice(0, 40), []);
});

test('the room said to be clear holds nothing', () => {
  const [ship, ground] = [moorings.airshipOf(SEED), moorings.groundOf(SEED)];
  const spread = (index: number, by: number): number => ((index * by) % 1) * 2 - 1;
  for (let index = 1; index <= 20000; index++) {
    const spot = ashore(ship, [spread(index, 0.7548776662) * 1300, spread(index, 0.5698402910) * 330, spread(index, 0.3819660113) * 620]);
    const way = normalize([spread(index, 0.8191725134), spread(index, 0.6710436067), spread(index, 0.5497004779)]);
    const room = ground.clearOf(spot);
    for (const share of [0, 0.5, 0.99]) assert.ok(room === 0 || !ground.holds(add(spot, scale(way, room * share))), `${room.toFixed(2)} m said to be clear at ${index}`);
  }
});

test('a coarser level is a cheaper one', () => {
  const sizeAt = (fineness: number): number => hullMesh(AIRSHIP, fineness).length + podMesh(AIRSHIP, fineness).length;
  assert.ok(sizeAt(0.22) < sizeAt(0.5) / 3 && sizeAt(0.5) < sizeAt(1) / 3);
});

test('every room of the palace has an entry of its own', () => {
  const page = readFileSync('src/app/index.html', 'utf8');
  assert.deepEqual(Object.keys(moorings.roomsOf(SEED)).sort(), [...ROOM_PLACES].sort());
  for (const room of ROOM_PLACES) assert.equal(page.split(`data-place="${room}"`).length, 2, `${room} is not on the page once`);
});

test('the lift takes whoever waits to every floor and never moves with an open door', () => {
  const lift = createLift(AIRSHIP);
  const still = airshipSpans(AIRSHIP);
  const { at: [x, z], floors } = liftPlan(AIRSHIP);
  const doorZ = z - AIRSHIP.lift.half + AIRSHIP.lift.wall / 2;
  const heightNow = (): number => lift.shown(1).foot[1];
  const isOpenAt = (stop: number): boolean => lift.shown(1).doors[stop]![1] - floors[stop]! > HEAD;
  const run = (feet: () => Place, isDone: () => boolean): void => {
    for (let step = 0; step < 60 * 90 && !isDone(); step++) {
      const wasOpen = floors.some((floor, stop) => lift.shown(1).doors[stop]![1] > floor);
      lift.step([feet()], 1 / 60);
      assert.ok(!wasOpen || lift.risen() === 0, 'it moved with an open door');
    }
    assert.ok(isDone(), `it never came, and stands at ${heightNow()}`);
  };
  const walkIn = (stop: number): void => {
    for (let to = doorZ - 6; to <= z; to += 0.2) {
      const spans = [...still(x, to), ...lift.spansAt(x, to)].filter(({ top }) => top > floors[stop]! - 1).sort((a, b) => a.low - b.low);
      const under = spans.filter(({ low }) => low < floors[stop]! + 0.3).reduce((top, span) => Math.max(top, span.top), -Infinity);
      const over = spans.find(({ low }) => low >= floors[stop]! + 0.3)?.low ?? Infinity;
      assert.ok(Math.abs(under - floors[stop]!) < STEP_UP && over - under > HEAD, `the way in at stop ${stop} is shut at ${to.toFixed(1)}: ${under.toFixed(2)} under ${over.toFixed(2)}`);
    }
  };
  for (const [from, to] of [[0, 3], [3, 1], [1, 2], [2, 0]] as const) {
    run(() => [x, floors[from]!, doorZ - 4], () => heightNow() === floors[from] && isOpenAt(from));
    walkIn(from);
    lift.rideTo(to);
    run(() => [x, heightNow(), z], () => heightNow() === floors[to] && isOpenAt(to));
    walkIn(to);
  }
});

test('nobody is shut in the doorway of the lift', () => {
  const lift = createLift(AIRSHIP);
  const { at: [x, z], floors } = liftPlan(AIRSHIP);
  const before: Place = [x, floors[3]!, z - AIRSHIP.lift.half - 3];
  const between: Place = [x, floors[3]!, z - AIRSHIP.lift.half + AIRSHIP.lift.wall / 2];
  for (let step = 0; step < 120; step++) lift.step([before], 1 / 60);
  lift.rideTo(0);
  for (let step = 0; step < 300; step++) lift.step([between], 1 / 60);
  assert.ok(lift.shown(1).foot[1] === floors[3] && lift.shown(1).doors[3]![1] > floors[3]! + HEAD);
});

test('every sign is spelled in letters that are drawn', () => {
  for (const { name, pieces } of standsOf(AIRSHIP).filter(({ name }) => name.startsWith('lift stop') || name.startsWith('way'))) {
    assert.ok(JSON.stringify(pieces).includes('"enamel"'), `${name} carries no board`);
  }
});

test('whoever wakes in the shaft wakes in the cab', () => {
  const lift = createLift(AIRSHIP);
  const { at: [x, z], floors } = liftPlan(AIRSHIP);
  lift.step([[x, floors[1]! + 7, z]], 1 / 60);
  assert.ok(lift.isAboard([x, floors[1]! + 7, z]) && lift.goesTo() === 1);
});

test('the floor of the lift takes its rider straight up the shaft', () => {
  const riding = airshipIn({ radius: RADIUS, heightAt: () => 100, seenFrom: [0, 1, 0], looksAt: [0, 0, 1] });
  const [ship, lift, ground] = [riding.airshipOf(SEED), riding.liftOf(SEED), riding.groundOf(SEED)];
  const { at: [x, z], floors } = liftPlan(AIRSHIP);
  let feet = ashore(ship, [x, floors[0]!, z]);
  lift.step([aboard(ship, feet)], 1 / 60);
  lift.rideTo(3);
  for (let step = 0; step < 60 * 60; step++) {
    lift.step([aboard(ship, feet)], 1 / 60);
    feet = add(feet, ground.floorMoves(feet) ?? [0, 0, 0]);
  }
  const [alongNow, height, asideNow] = aboard(ship, feet);
  assert.ok(Math.abs(height - floors[3]!) < 0.01 && Math.hypot(alongNow - x, asideNow - z) < 0.01, `the rider ends at ${alongNow}, ${height}, ${asideNow}`);
  assert.equal(ground.floorMoves(ashore(ship, [x, floors[3]!, z - 20])), undefined);
});

test('no air aboard veils the far end of a hall', () => {
  const painted = readFileSync(new URL('../src/engine/gpu/shaders/airship.wgsl.ts', import.meta.url), 'utf8').replace(/^\/\*\*.*?\*\//s, '');
  assert.doesNotMatch(painted, /mist|fog|haze/i);
});
