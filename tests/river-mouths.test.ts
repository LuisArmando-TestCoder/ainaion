/** @central Where a cave river meets still water the two are one water: the river finds its way into the deep part, lies at the level of the lake from the shore on, has calmed down by then, and only thins out where the lake already covers it. A fall under the plateau hops down its rock. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LEVEL_STAGE, RIVER_MESH, STILL_SHEET, THREAD_SHEET, waterBody } from '../src/engine/mesh/river-mesh.ts';
import { caveWaters } from '../src/engine/mesh/roots/stream-mesh.ts';
import { CAVE_RIVER, RIFT_RIVER } from '../src/engine/world/roots/cave-rivers.ts';
import { keyOf, ledgesOf } from '../src/engine/world/rivers/ledges.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';

const COVERED = 0.5;
const courses = [CAVE_RIVER, RIFT_RIVER];

test('every river that ends in still water runs on into the deep of it, level and calm', () => {
  for (const { net, plan: { still, name } } of courses) {
    const mouths = net().lines.filter((line) => still.past(...line.at(-1)!.at) < 0);
    assert.ok(mouths.length > 0, name);
    for (const line of mouths) {
      const inside = line.slice(line.findLastIndex(({ at }) => still.past(...at) >= 0) + 1);
      assert.ok(still.past(...line.at(-1)!.at) < -still.shelves);
      for (const { at, level, leaves, white } of inside) {
        assert.ok(Math.abs(level - still.level) < 1e-6, `${name} lies ${level - still.level} m over its lake`);
        assert.ok(leaves < 0.05 || still.past(...at) < -COVERED, `${name} thins out on a dry shore`);
        assert.ok(white < 0.2, `${name} foams in its lake`);
      }
    }
  }
});

test('still water is laid first and a hair lower, so a river lies on it and never tears it open', () => {
  for (const [{ body: { corners, triangles, pieces } }, { plan: { still } }] of [[caveWaters().caves, CAVE_RIVER], [caveWaters().rift, RIFT_RIVER]] as const) {
    const sheetOf = (corner: number): number => corners[corner * RIVER_MESH.floats + RIVER_MESH.floats - 1]!;
    const isStill = pieces.map(({ first }) => sheetOf(triangles[first]!) === STILL_SHEET);
    assert.ok(isStill[0] && isStill.lastIndexOf(true) < isStill.indexOf(false));
    assert.ok(corners[triangles[0]! * RIVER_MESH.floats + 1]! < still.level - 0.01);
  }
});

test('a fall under the plateau slides over uneven ledges, and no lane of its water ever cuts through another', () => {
  const [hop, drop] = [1.5, 9];
  const point = (x: number, level: number) => ({ at: [x, 0] as const, level, half: 1, deep: 0.4, speed: 1, white: 1, leaves: 0, carved: 0 });
  const { corners } = waterBody({ hops: hop, lines: [[point(0, drop), point(6, 0), point(8.5, 0)]] }, LEVEL_STAGE);
  const wide = RIVER_MESH.across + 1;
  const rows = Array.from({ length: corners.length / RIVER_MESH.floats / wide }, (_, row) => {
    const at = (row * wide + RIVER_MESH.across / 2) * RIVER_MESH.floats;
    return { x: corners[at]!, y: corners[at + 1]!, lane: corners[at + RIVER_MESH.floats - 1]!, falls: corners[at + 10]! < 0 };
  }).filter(({ falls }) => falls);
  const lanes = RIVER_MESH.cascade.lanes.map((_, lane) => rows.filter((row) => row.lane === lane));
  lanes.slice(1).forEach((lane, index) => lane.slice(1, -1).forEach(({ y }, row) => assert.ok(y > lanes[index]![row + 1]!.y)));
  const falls = lanes[0]!.slice(1).map(({ y }, row) => lanes[0]![row]!.y - y);
  assert.ok(falls.every((fall) => fall >= -1e-6));
  assert.ok(Math.max(...falls) > 2.5 * Math.min(...falls.slice(1, -1)));
});

test('the brink of a fall is no ruler: its lip is bent and notched, and the falling water starts on that same lip', () => {
  const point = (x: number, level: number) => ({ at: [x, 0] as const, level, half: 2, deep: 0.4, speed: 1, white: 0, leaves: 0, carved: 0 });
  for (const hops of [0, 1.5]) {
    const { corners } = waterBody({ hops, lines: [[point(0, 8), point(2.5, 8), point(5, 8), point(9, 0), point(11.5, 0)]] }, LEVEL_STAGE);
    const wide = RIVER_MESH.across + 1;
    const rows = Array.from({ length: corners.length / RIVER_MESH.floats / wide }, (_, row) => Array.from({ length: wide }, (__, column) => {
      const at = (row * wide + column) * RIVER_MESH.floats;
      return { place: [corners[at]!, corners[at + 1]!, corners[at + 2]!], falls: corners[at + 10]! < 0 };
    }));
    const starts = rows.findIndex(([first]) => first!.falls);
    const lip = rows.slice(0, starts).filter(([first]) => first!.place[1]! > 4).at(-1)!.map(({ place }) => place);
    assert.deepEqual(rows[starts]!.map(({ place }) => place), lip);
    const out = lip.map(([x]) => x!);
    assert.ok(Math.max(...out) - Math.min(...out) > 0.5);
    assert.ok(new Set(lip.map(([, y]) => y)).size > 5);
  }
});

const spread = (values: readonly number[]): number => {
  const mean = values.reduce((sum, one) => sum + one, 0) / values.length;
  return Math.sqrt(values.reduce((sum, one) => sum + (one - mean) ** 2, 0) / values.length) / mean;
};

test('the steps of a long staircase of falls are as uneven as those of real streams, in height and in distance', () => {
  const { lines, falls } = CAVE_RIVER.net();
  const own = falls.filter(({ river }) => river === 0);
  const metres = own.slice(1).map(({ lip }, index) => Math.hypot(...[0, 1].map((axis) => lines[0]![lip]!.at[axis]! - lines[0]![own[index]!.lip]!.at[axis]!)));
  assert.ok(own.length > 12);
  assert.ok(spread(metres) > 0.45, `distances vary by ${spread(metres).toFixed(2)}`);
  assert.ok(spread(own.map(({ drop }) => drop)) > 0.5);
});

test('ledges are drawn once, unevenly, and end where the fall ends', () => {
  const ledges = ledgesOf(12, 1.5, keyOf([3, 4]));
  assert.deepEqual(ledges, ledgesOf(12, 1.5, keyOf([3, 4])));
  assert.deepEqual([ledges[0], Math.round(ledges.at(-1)!.out * 1e6), Math.round(ledges.at(-1)!.down * 1e6)], [{ out: 0, down: 0 }, 1e6, 1e6]);
  assert.ok(spread(ledges.slice(1).map(({ down }, index) => down - ledges[index]!.down)) > 0.3);
});

test('water is drawn after everything that stands in it or behind it, the being included', () => {
  const pipeline = readFileSync(new URL('../src/engine/gpu/view-pipeline.ts', import.meta.url), 'utf8');
  const hollow = pipeline.slice(pipeline.indexOf('const hollow ='), pipeline.indexOf('const caveAir ='));
  assert.ok(hollow.lastIndexOf('drawWaters(') > hollow.lastIndexOf('figure.draw('));
  const roots = readFileSync(new URL('../src/engine/gpu/roots-pass.ts', import.meta.url), 'utf8');
  assert.equal(roots.split('stream.draw(').length, 2);
  assert.ok(roots.indexOf('stream.draw(') > roots.indexOf('drawWaters: (overGround, seen'));
});

test('the ground is copied before any water is drawn, and only for a view that holds water', () => {
  const pipeline = readFileSync(new URL('../src/engine/gpu/view-pipeline.ts', import.meta.url), 'utf8');
  assert.equal(pipeline.split('groundUnderWater.passOver(').length, 2);
  for (const file of ['river-pass', 'stream-drawer']) {
    const drawer = readFileSync(new URL(`../src/engine/gpu/${file}.ts`, import.meta.url), 'utf8');
    assert.ok(drawer.indexOf('length === 0) return 0;') < drawer.indexOf('overGround();'), file);
    assert.match(drawer, /farthestFirst\(/);
  }
});

test('nothing stands in a bed: the river carves last, whatever stone, vine or bump is laid over its way', () => {
  const { stone } = shapeRoots();
  const isWet = (course: (typeof courses)[number], x: number, z: number, level: number): boolean => course.stoneLeft(x, level, z) > 0 || stone(x, level - 0.05, z) <= 0;
  for (const course of courses) {
    const dry = course.net().lines.flat().filter(({ at: [x, z], level }) => !isWet(course, x, z, level));
    assert.deepEqual(dry.map(({ at }) => at.map(Math.round)), [], course.plan.name);
  }
});

test('the stream of the rift runs on out of its pool and falls to where the cave river takes it up', () => {
  const spill = RIFT_RIVER.net().lines.at(-1)!;
  const { still } = RIFT_RIVER.plan;
  assert.ok(still.past(...spill[0]!.at) < -still.shelves);
  const { lip, foot, half } = CAVE_RIVER.trickles().at(-1)!;
  assert.ok(half! > 1);
  assert.deepEqual([lip[0], lip[2]], spill.at(-1)!.at, 'the fall starts where the stream ends, with no gap between them');
  assert.equal(half, spill.at(-1)!.half);
  assert.ok(Math.abs(lip[1] - spill.at(-1)!.level) < 0.05);
  assert.ok(spill.slice(-2).every(({ leaves }) => leaves === 0));
  const taken = CAVE_RIVER.net().lines.find(([first]) => Math.hypot(first!.at[0] - foot[0], first!.at[1] - foot[2]) < 1e-6)!;
  assert.ok(taken[0]!.white > 0.7);
  assert.ok(taken[0]!.half > half! * 1.2, 'the pool that a fall beats out is wider than the fall');
  assert.ok(CAVE_RIVER.net().lines[1]!.at(-1)!.level === CAVE_RIVER.plan.still.level);
});

test('water that drips from a roof is a thread one can see past, never a sheet', () => {
  assert.ok(RIVER_MESH.trickle.half <= 0.1);
  const { corners } = waterBody({ lines: [], trickles: [{ lip: [0, 20, 0], foot: [0, 0, 0] }] }, LEVEL_STAGE);
  const sheets = new Set(Array.from({ length: corners.length / RIVER_MESH.floats }, (_, corner) => corners[corner * RIVER_MESH.floats + RIVER_MESH.floats - 1]));
  assert.deepEqual([...sheets], [THREAD_SHEET]);
});

test('a fall hides what is behind it, and one that lands as loose spray does not', () => {
  const fallsFrom = (drop: number): boolean[] => waterBody({ lines: [], trickles: [{ lip: [0, drop, 0], foot: [0, 0, 3], half: 2 }] }, LEVEL_STAGE).pieces.map(({ isFalling }) => isFalling!);
  assert.ok(fallsFrom(12).every(Boolean));
  assert.ok(!fallsFrom(120).some(Boolean));
});
