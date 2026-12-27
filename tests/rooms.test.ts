import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { loadRootsPatiently, ROOT_TUFT_FLOATS, ROOT_VERTEX_BYTES, sowTile, WRITING_VERTEX_FLOATS } from '../src/engine/mesh/index.ts';
import { LIMB } from '../src/engine/body/anatomy.ts';
import { canWrite, clueOnRoot, EVENINGS, KNITTED, layRootGround, planRoots, ROOM_MESSAGES, ROOM_THINGS, roomHolding, ROOT_GROUND, type Spot, writeInRoom } from '../src/engine/world/index.ts';
import { STEP_UP } from '../src/engine/physics/walker.ts';

const plan = planRoots();
const { rooms } = plan;
const load = hurried(loadRootsPatiently());
const ground = layRootGround(load.skin);
const PACE = 0.4;

for (const room of rooms) {
  const { name, hollow: { door, heart, exit, radius }, lamp, stain } = room;
  const levels = new Map<string, number>();
  const reach = Math.max(...[door, exit].map((end) => Math.hypot(end[0] - heart[0], end[2] - heart[2]))) + 2;
  const first = `${Math.round(door[0] / PACE)},${Math.round(door[2] / PACE)}`;
  levels.set(first, ground.topUnder(door[0], door[2], door[1], 1)!);
  const queue = [first];
  for (let key = queue.pop(); key; key = queue.pop()) {
    const [i, k] = key.split(',').map(Number) as [number, number];
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [x, z, next] = [(i + di) * PACE, (k + dk) * PACE, `${i + di},${k + dk}`];
      const top = ground.topUnder(x, z, levels.get(key)!, ROOT_GROUND.headroom);
      if (levels.has(next) || top === undefined || Math.hypot(x - heart[0], z - heart[2]) > reach || Math.abs(top - levels.get(key)!) > STEP_UP) continue;
      const isWithin = ground.roofOver(x, z, top + 0.1) < top + 9 || [door, exit].some((end) => Math.hypot(x - end[0], z - end[2]) < 4);
      if (!isWithin) continue;
      levels.set(next, top);
      queue.push(next);
    }
  }
  const isReached = (at: Spot): boolean => [...levels].some(([key, level]) => Math.hypot(...key.split(',').map((place, axis) => Number(place) * PACE - at[axis * 2]!)) < 0.8 && Math.abs(level - at[1]) < 1.2);

  test(`${name}: he walks in from the root, reaches everything in it and leaves farther along`, () => {
    for (const [what, at] of Object.entries({ heart, exit, lamp, stain })) assert.ok(isReached(at), `the ${what} is not reached`);
    assert.ok(Math.hypot(door[0] - exit[0], door[2] - exit[2]) > 10, 'the way out is beside the way in');
  });

  test(`${name}: the lamp, the ink and the prints lie on a level floor`, () => {
    for (const [x, , z] of [lamp, stain, heart, ...room.prints.map(({ at }): Spot => [at[0], heart[1], at[1]])]) {
      assert.ok(Math.abs(ground.topUnder(x, z, heart[1], 1)! - heart[1]) < 0.12, `the floor at ${x.toFixed(1)}, ${z.toFixed(1)} is ${(ground.topUnder(x, z, heart[1], 1)! - heart[1]).toFixed(2)} m off`);
    }
  });

  test(`${name}: his words stand whole on the wall at the height of his hand`, () => {
    const signs = writeInRoom(room);
    const { letter, handHeight } = ROOM_THINGS.writing;
    const middle = signs.reduce((sum, { at }) => sum + at[1] - heart[1] + letter / 2, 0) / signs.length;
    assert.ok(Math.abs(middle - handHeight) < 0.4);
    assert.equal(signs.length, ROOM_MESSAGES[name].replaceAll(' ', '').length);
    const run = load.writing.runs[rooms.indexOf(room)]!;
    const { vertices } = load.writing;
    for (const { sign, at } of signs) {
      let laid = 0;
      for (let vertex = run.first; vertex < run.first + run.count; vertex += 3) {
        const own = [0, 1, 2].map((next) => vertices.subarray((vertex + next) * WRITING_VERTEX_FLOATS, (vertex + next) * WRITING_VERTEX_FLOATS + 3)) as [Float32Array, Float32Array, Float32Array];
        if (own.some(([x, y, z]) => Math.hypot(x! - at[0], z! - at[2]) > 1.5 || y! < at[1] - 0.1 || y! > at[1] + letter * 1.2)) continue;
        laid += 1;
      }
      assert.ok(laid > 0, `${sign} lies on no wall`);
    }
  });

  test(`${name}: no grass grows in it`, () => {
    const signed = new Int8Array(load.vertices);
    const lawn = { ...load.skin, levelAt: (corner: number) => signed[corner * ROOT_VERTEX_BYTES + 13]! / 127, rooms, clue: clueOnRoot(plan).at };
    const near = load.tiles.filter(({ centre, radius: wide }) => Math.hypot(...centre.map((metres, axis) => metres - heart[axis]!)) < wide + radius + 4);
    const sown = near.map((tile) => sowTile(lawn, tile));
    assert.ok(sown.some(({ length }) => length > 0), 'grass grows round it');
    for (const tufts of sown) for (let tuft = 0; tuft < tufts.length; tuft += ROOT_TUFT_FLOATS) {
      const at = [...tufts.subarray(tuft, tuft + 3)] as unknown as Spot;
      assert.equal(roomHolding([room], at), undefined, `a tuft at ${at.map((metres) => metres.toFixed(1)).join()}`);
    }
    assert.ok(radius > 0);
  });
}

test('his words are the ones that were approved', () => {
  const approved = Object.fromEntries(readFileSync('tests/room-messages.txt', 'utf8').trim().split('\n').map((line) => line.split(/: (.*)/, 2)));
  for (const [name, words] of Object.entries(ROOM_MESSAGES)) assert.equal(words, approved[name]);
  for (const words of Object.values(ROOM_MESSAGES)) assert.ok(canWrite(KNITTED, words));
});

test('the prints are of his own foot, and stop side by side in the middle', () => {
  const [{ prints, hollow: { heart } }] = rooms.filter(({ name }) => name === 'footprints') as [(typeof rooms)[number]];
  const { long, apart } = ROOM_THINGS.prints;
  assert.ok(long > LIMB.foot * 1.1 && long < LIMB.foot * 1.7, `the print is ${long} m, his foot from ankle to toe ${LIMB.foot} m`);
  for (const { at } of prints.slice(-2)) assert.ok(Math.hypot(at[0] - heart[0], at[1] - heart[2]) < apart + 1e-6);
});

test('of about thirty evenings one is the world\'s own and one was never finished', () => {
  const { evenings } = rooms.find(({ name }) => name === 'evenings')!;
  assert.equal(evenings.length, EVENINGS.count);
  assert.deepEqual(evenings.filter(({ isChosen }) => isChosen).map(({ tint, strength }) => [...tint, strength]), [[1, 1, 1, 1]]);
  assert.equal(evenings.filter(({ isUnfinished }) => isUnfinished).length, 1);
  evenings.forEach(({ toward: a }, which) => evenings.slice(which + 1).forEach(({ toward: b }) => assert.ok(Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > EVENINGS.wide * 1.9, 'two evenings overlap')));
});
