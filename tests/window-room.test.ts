import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { loadRootsPatiently } from '../src/engine/mesh/index.ts';
import { aimedAt, begunCarving, CARVING, carvingWallIn, createCarving, isOnPanel, layRootGround, planRoots, ROOTS, shapeRoots, type Spot, wallAt, writeInRoom } from '../src/engine/world/index.ts';
import { CARVING_PLAY, createCarvingPlay, openCarvingKeep } from '../src/app/carving-play.ts';

const plan = planRoots();
const room = plan.rooms.find(({ name }) => name === 'window')!;
const { heart, radius, opening } = room.hollow;
const bench = room.bench!;
const wall = carvingWallIn(room);
const { stone } = shapeRoots(plan);
const [columns, rows] = CARVING.cells;
const depthsOf = (cells: Uint8Array, half: 0 | 1): number => cells.reduce((sum, depth, index) => sum + (Math.floor((index % columns) / (columns / 2)) === half ? depth : 0), 0);

const drawer = (): Storage => {
  const kept = new Map<string, string>();
  return { getItem: (name: string) => kept.get(name) ?? null, setItem: (name: string, value: string) => void kept.set(name, value) } as unknown as Storage;
};

const eyeBefore = (across: number, up: number, metres = 1.4): { readonly eye: Spot; readonly look: Spot } => {
  const at = wallAt(wall, [across, up]);
  const eye: Spot = [at[0] - wall.ahead[0] * metres, heart[1] + CARVING_PLAY.eyes, at[2] - wall.ahead[1] * metres];
  const away = at.map((value, axis) => value - eye[axis]!) as unknown as Spot;
  const size = Math.hypot(...away);
  return { eye, look: [away[0] / size, away[1] / size, away[2] / size] };
};

const ground = layRootGround(hurried(loadRootsPatiently()).skin);

test('the window is the highest of the rooms', () => {
  for (const other of plan.rooms) if (other !== room) assert.ok(heart[1] > other.hollow.heart[1] + 5);
});

test('from the bench the mist lies open before him for a long way', () => {
  const eyes: Spot = [bench.at[0], bench.at[1] + 1.25, bench.at[2]];
  let open = 0;
  for (let aside = -0.4; aside <= 0.401; aside += 0.1) {
    const [x, z] = [Math.sin(opening!.toward + aside), Math.cos(opening!.toward + aside)];
    let metres = 1;
    while (metres < 60 && stone(eyes[0] + x * metres, eyes[1], eyes[2] + z * metres) < 0) metres += 0.5;
    open += metres >= 50 ? 1 : 0;
  }
  assert.ok(open >= 6, `${open} of 9 ways are open`);
  assert.ok(ROOTS.floor < heart[1] - 100);
});

test('the bench stands on the floor, is stood upon where it is drawn, and faces the opening', () => {
  assert.ok(Math.abs(ground.topUnder(bench.at[0], bench.at[2], heart[1] + 1, 2)! - heart[1] - bench.tall) < 0.03);
  const before = [bench.at[0] + bench.faces[0] * 0.8, bench.at[2] + bench.faces[1] * 0.8] as const;
  assert.ok(Math.abs(ground.topUnder(...before, heart[1] + 1, 2)! - heart[1]) < 0.12);
});

test('the chisel leans in the open, its tip on the stone and its handle against the wall', () => {
  const { tip, along } = createCarving(wall).chisel();
  const floor = ground.topUnder(tip[0], tip[2], heart[1] + 0.5, 0.6)!;
  assert.ok(tip[1] > floor - 0.02 && tip[1] < floor + 0.04, `the tip is ${(tip[1] - floor).toFixed(2)} m over the stone`);
  const [x, y, z] = tip.map((value, axis) => value + along[axis]! * CARVING.chisel.long) as unknown as Spot;
  const flat = Math.hypot(along[0], along[2]);
  const topBehind = (metres: number): number => ground.topUnder(x + (along[0] / flat) * metres, z + (along[2] / flat) * metres, heart[1] + 0.5, 0.6)!;
  assert.ok(topBehind(0) < y + 0.02, `the handle is ${(topBehind(0) - y).toFixed(2)} m inside the wall`);
  assert.ok(topBehind(0.05) > y, 'the handle leans on air');
});

test('the carving keeps clear of his words', () => {
  for (const { at } of writeInRoom(room)) {
    const { ahead: [x, z] } = wall;
    const [dx, dz] = [at[0] - heart[0], at[2] - heart[2]];
    assert.ok(Math.abs(Math.atan2(dz * x - dx * z, dx * x + dz * z)) * radius > CARVING.size[0] / 2 + 0.05);
  }
});

test('the left half is carved, and the right has only faint lines to follow', () => {
  const cells = begunCarving();
  assert.ok(depthsOf(cells, 0) > 12 * depthsOf(cells, 1));
  assert.ok(depthsOf(cells, 1) > 0);
});

test('the chisel cuts where he looks', () => {
  for (const [across, up] of [[0.8, 1.5], [1.2, 0.8], [0.3, 2]] as const) {
    const { eye, look } = eyeBefore(across, up);
    const { at } = aimedAt(wall, eye, look)!;
    assert.ok(Math.hypot(at[0] - across, at[1] - up) < 0.01);
    assert.ok(isOnPanel(at));
  }
});

test('what he makes stays, and nothing is cut from afar, off the panel or while he only looks', () => {
  const store = drawer();
  const keep = openCarvingKeep(7, () => store);
  const carving = createCarving(wall);
  const play = createCarvingPlay(carving, keep);
  const untouched = carving.cells.slice();
  play.step({ ...eyeBefore(0.8, 1.5), works: false }, 1 / 60);
  play.step({ ...eyeBefore(0.8, 1.5, 3), works: true }, 1 / 60);
  play.step({ ...eyeBefore(2.4, 1.5), works: true }, 1 / 60);
  assert.deepEqual(carving.cells, untouched);
  let knocks = 0;
  for (let step = 0; step <= 40; step++) knocks += play.step({ ...eyeBefore(0.5 + step * 0.015, 1.5), works: true }, 1 / 60) > 0 ? 1 : 0;
  assert.ok(knocks > 4 && knocks < 30, `${knocks} knocks`);
  assert.ok(carving.cells[Math.round(((1.5 - CARVING.low) / CARVING.size[1]) * rows) * columns + Math.round((0.8 / CARVING.size[0] + 0.5) * columns)]! > 120);
  for (let step = 0; step < 60; step++) play.step(undefined, 1 / 60);
  const again = createCarving(wall);
  createCarvingPlay(again, openCarvingKeep(7, () => store));
  assert.deepEqual(again.cells, carving.cells);
});

test('a browser that keeps nothing, or something broken, leaves the wall as it was', () => {
  const broken = { getItem: () => 'not a wall', setItem: () => { throw new Error('full'); } } as unknown as Storage;
  const carving = createCarving(wall);
  createCarvingPlay(carving, openCarvingKeep(7, () => broken));
  assert.deepEqual(carving.cells, begunCarving());
});
