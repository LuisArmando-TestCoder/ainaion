/** @central A bridge of stone as a body meets it: nothing of it lets a falling body through, its ways and stairs can be walked from end to end, and asking it costs little however tall it stands. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { masonryMesh, STONE_ORDER } from '../src/engine/mesh/bridges/index.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { type Bridge, bridgeGround, columnsOf, deckAt, isMasonry, MASONRY, masonryPlan, type Stair } from '../src/engine/world/bridges/index.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const FASTEST_IN_A_FRAME = 19 / 20;
const STEP_UP = 0.55;
const UNDERFOOT = 0.3;
const BODY = 1.75;

const stones = VOLUNA_OF_THE_WORLD.trails!.bridgesOf(WORLD_SEED).filter(isMasonry);
const great = stones.at(-1)!;
const crossing = stones[0]!;

const worldOf = ({ foot, ahead, up, aside }: Bridge, x: number, y: number, z: number): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));

[great, crossing].forEach((bridge) => {
  const { name } = bridge.level;
  const { parts } = masonryPlan(bridge);
  const columns = columnsOf(parts);
  const ground = bridgeGround([bridge]);

  test(`${name}: whoever falls on any stone of it lands on that stone`, () => {
    const wide = bridge.level.half + bridge.level.beside;
    const topAt = (x: number, z: number): number => columns.spansAt(x, z).at(-1)?.top ?? -Infinity;
    const isLevelAround = (x: number, z: number, top: number): boolean => [[0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]].every(([dx, dz]) => Math.abs(topAt(x + dx!, z + dz!) - top) < 0.3);
    const missed: string[] = [];
    let landed = 0;
    for (let x = -bridge.long / 2; x < bridge.long / 2; x += 0.71) for (let z = -wide; z < wide; z += 0.43) {
      const highest = topAt(x, z);
      if (!isLevelAround(x, z, highest)) continue;
      const stone = worldOf(bridge, x, highest, z);
      const way = normalize(stone);
      let height = length(stone) + 6.8;
      let floor = ground.topUnder(way, height, UNDERFOOT);
      while (height - FASTEST_IN_A_FRAME > floor && height > length(stone) - 3) {
        height -= FASTEST_IN_A_FRAME;
        floor = ground.topUnder(way, height, UNDERFOOT);
      }
      if (floor < length(stone) - 0.35) missed.push(`${x.toFixed(2)}, ${z.toFixed(2)}: ${(floor - length(stone)).toFixed(2)}`);
      landed += 1;
    }
    assert.deepEqual(missed, []);
    assert.ok(landed > 500, `${landed} landings`);
  });

  test(`${name}: the road can be walked from end to end, and both parapets hold`, () => {
    const outer = bridge.level.half + MASONRY.parapet.thick / 2;
    let height = deckAt(bridge, -bridge.long / 2);
    for (let x = -bridge.long / 2; x < bridge.long / 2; x += 0.2) for (const z of [-1.5, 0, 1.5]) {
      const next = columns.spansAt(x, z).findLast(({ low }) => low < height + BODY);
      assert.ok(next && Math.abs(next.top - height) < STEP_UP, `the road breaks at ${x.toFixed(1)}, ${z}: ${next?.top.toFixed(2)} after ${height.toFixed(2)}`);
      if (z === 1.5) height = next.top;
      for (const side of [-outer, outer]) {
        const beside = columns.spansAt(x, side).findLast(({ low }) => low < height + BODY);
        assert.ok(!beside || beside.top > height - STEP_UP, `one falls off at ${x.toFixed(1)}`);
      }
    }
  });

  test(`${name}: a place is asked for a handful of stones, not for the whole bridge`, () => assert.ok(columns.mostInCell <= 48, `${columns.mostInCell} of ${parts.length}`));
});

test('merlons stand higher than the crenels between them, and a loop is open to the eye', () => {
  const columns = columnsOf(masonryPlan(great).parts);
  const line = great.level.half + MASONRY.parapet.thick / 2;
  const over = Array.from({ length: 400 }, (_, index) => {
    const x = 20 + index * 0.05;
    return columns.spansAt(x, line).at(-1)!.top - deckAt(great, x);
  });
  const { tall, merlon } = MASONRY.parapet;
  assert.ok(over.some((top) => Math.abs(top - tall) < 0.1) && over.some((top) => top > tall + merlon.tall));
});

test('every stair of a tower leads from its door to the wall-walk, step by step and under open air', () => {
  const { parts, wards } = masonryPlan(great);
  const columns = columnsOf(parts);
  const stairs = parts.filter((part): part is Stair => part.shape === 'stair' && part.steps * part.rise > 15 && part.thick === MASONRY.stair.thick);
  assert.equal(stairs.length, wards.length);
  stairs.forEach((stair, which) => {
    const radius = (stair.inner + stair.outer) / 2;
    let height = stair.low;
    for (let step = 0; step < stair.steps + 4; step += 0.25) {
      const angle = stair.from + (step / stair.perTurn) * 2 * Math.PI;
      const spans = columns.spansAt(stair.at[0] + Math.cos(angle) * radius, stair.at[1] + Math.sin(angle) * radius);
      const next = spans.findLast(({ low }) => low < height + BODY)!;
      assert.ok(next.top - height < STEP_UP, `stair ${which} is shut at step ${step} of ${stair.steps}: ${next.top} after ${height}`);
      height = next.top;
      const roof = spans.find(({ low }) => low > height)?.low ?? Infinity;
      assert.ok(roof - height > 1.8, `stair ${which} is too low at step ${step}`);
    }
    assert.ok(Math.abs(height - stair.low - stair.steps * stair.rise) < 0.05, `stair ${which} ends at ${height}`);
  });
});

test('nothing is drawn across the shaft of a tower but the stones that bear', () => {
  const { parts, wards } = masonryPlan(great);
  const columns = columnsOf(parts);
  const lying: (readonly Vec3[])[] = [];
  Object.values(masonryMesh(great, 1)).forEach((mesh) => {
    for (let at = 0; at < mesh.length; at += 3 * WORK_VERTEX_FLOATS) {
      if (Math.abs(mesh[at + 4]!) > 0.5) lying.push([0, 1, 2].map((corner) => [...mesh.subarray(at + corner * WORK_VERTEX_FLOATS, at + corner * WORK_VERTEX_FLOATS + 3)] as unknown as Vec3));
    }
  });
  const sideOf = ([ax, , az]: Vec3, [bx, , bz]: Vec3, x: number, z: number): number => (bx - ax) * (z - az) - (bz - az) * (x - ax);
  wards.forEach(({ at, low, tall, inner }, which) => {
    const inShaft = lying.filter((corners) => corners.some(([, y]) => y > low + 0.1 && y < low + tall - 0.7) && corners.every(([x, , z]) => Math.hypot(x - at[0], z - at[1]) < 3 * inner));
    Array.from({ length: 24 }, (_, probe) => probe).forEach((probe) => {
      const [x, z] = [at[0] + Math.cos(probe * 2.4) * inner * Math.sqrt((probe + 0.5) / 25), at[1] + Math.sin(probe * 2.4) * inner * Math.sqrt((probe + 0.5) / 25)];
      const spans = columns.spansAt(x, z);
      inShaft.forEach((corners) => {
        const sides = [0, 1, 2].map((corner) => sideOf(corners[corner]!, corners[(corner + 1) % 3]!, x, z));
        if (!sides.every((side) => side > 0) && !sides.every((side) => side < 0)) return;
        const height = corners.reduce((sum, [, y], corner) => sum + (y * sides[(corner + 1) % 3]!) / (sides[0]! + sides[1]! + sides[2]!), 0);
        assert.ok(spans.some((span) => height > span.low - 0.25 && height < span.top + 0.05), `tower ${which}: a sheet of stone lies across the shaft ${(height - low).toFixed(2)} m over its door`);
      });
    });
  });
});

test('every window is open right through the wall', () => {
  const { parts, wards } = masonryPlan(great);
  const columns = columnsOf(parts);
  wards.forEach(({ at, inner, outer, openings }) => openings.forEach(({ angle, low, tall }) => {
    for (let radius = inner - 0.1; radius < outer + 0.3; radius += 0.1) {
      const y = low + tall / 2;
      const spans = columns.spansAt(at[0] + Math.cos(angle) * radius, at[1] + Math.sin(angle) * radius);
      assert.ok(!spans.some(({ low: bottom, top }) => bottom < y && top > y), `a window at ${angle.toFixed(2)}, ${low.toFixed(1)} is shut at ${radius.toFixed(1)}`);
    }
  }));
});

test('what is drawn is what one meets: every corner of the stone lies on a solid part, and every one is a number', () => {
  const { whole, detail, inside } = masonryMesh(great, 1);
  const columns = columnsOf(masonryPlan(great).parts);
  const soft = ['banner', 'gold'].map((name) => STONE_ORDER.indexOf(name as (typeof STONE_ORDER)[number]));
  const isMet = (x: number, y: number, z: number): boolean => [-0.2, 0, 0.2].flatMap((dx) => [-0.2, 0, 0.2].map((dz) => [dx, dz])).some(([dx, dz]) => columns.spansAt(x + dx!, z + dz!).some(({ low, top }) => y > low - 0.45 && y < top + 0.45));
  const floating: string[] = [];
  for (const mesh of [whole, detail, inside]) for (let at = 0; at < mesh.length; at += WORK_VERTEX_FLOATS * 7) {
    const [x, y, z] = [mesh[at]!, mesh[at + 1]!, mesh[at + 2]!];
    assert.ok(Number.isFinite(x + y + z + mesh[at + 3]! + mesh[at + 6]! + mesh[at + 7]!));
    if (!soft.includes(mesh[at + 9]! % STONE_ORDER.length) && !isMet(x, y, z)) floating.push(`${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`);
  }
  assert.ok(floating.length < (whole.length / WORK_VERTEX_FLOATS / 7) * 0.004, `${floating.length} corners hang free, such as ${floating.slice(0, 6).join(' | ')}`);
});
