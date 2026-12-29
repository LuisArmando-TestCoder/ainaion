/** @central Holds the running waters under the plateau to what a river is. Each springs from a drip or a seep, runs downhill in a bed of its own and ends in still water, and nobody drowns in it. Its water never stands above the ground beside it, nothing grows under it, its body follows every bend smoothly, and it is mirrored only by those who stand near and above it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MIRROR_SEEN, mirroringAt, riftMirror } from '../src/engine/gpu/salt-mirror.ts';
import { RIVER_MESH, STILL_SHEET } from '../src/engine/mesh/river-mesh.ts';
import { caveWaters } from '../src/engine/mesh/roots/stream-mesh.ts';
import { planRoots, shapeRoots } from '../src/engine/world/index.ts';
import type { WaterCourse } from '../src/engine/world/rivers/index.ts';
import { BROOKS, CAVE_RIVER, isUnder, RIFT_POOL, RIFT_RIVER } from '../src/engine/world/roots/cave-rivers.ts';

const { stone } = shapeRoots();
const WADES = 1.4;
const COURSES = [CAVE_RIVER, RIFT_RIVER] as const;
const pointsOf = (course: WaterCourse) => course.net().lines.flat();
const groundUnder = (x: number, z: number, level: number): number => {
  let y = level + 6;
  while (y > level - 6 && stone(x, y, z) < 0) y -= 0.1;
  return y;
};

for (const course of COURSES) {
  const { plan: { name, still, springs } } = course;
  const { lines } = course.net();

  const { spill } = course.plan;
  const isNear = ([x, z]: readonly [number, number], [otherX, otherZ]: readonly [number, number]): boolean => Math.hypot(x - otherX, z - otherZ) <= spill!.net.step * 1.5;

  test(`${name}: every river springs under water that falls or out of its still water, and most drips find a river`, () => {
    for (const [first] of lines) assert.ok(still.past(...first!.at) < 0 || springs().some(({ at, from }) => Math.hypot(at[0] - first!.at[0], at[1] - first!.at[1]) < course.plan.net.step && from > first!.level + 2), `nothing feeds the river at ${first!.at.map(Math.round).join()}`);
    assert.equal(course.trickles().length, lines.length - (spill === undefined ? 0 : 1));
  });

  test(`${name}: the water never rises and ends in still water, in another river or over the lip it runs to`, () => {
    lines.forEach((line, river) => {
      line.forEach((point, index) => assert.ok(index === 0 || point.level <= line[index - 1]!.level + 1e-9));
      const end = line.at(-1)!;
      const joins = lines.some((other, at) => at !== river && other.some(({ at: [x, z] }) => Math.hypot(x - end.at[0], z - end.at[1]) < BROOKS.joinsCloser));
      assert.ok(still.past(...end.at) < course.plan.net.step / 2 || joins || (spill !== undefined && isNear(spill.lip, end.at)), `the river at ${end.at.map(Math.round).join()} ends in nothing`);
    });
  });

  test(`${name}: a river that has taken others in is wider than any of its springs`, () => {
    const [trunk] = lines;
    assert.ok(trunk!.at(-1)!.half > trunk![0]!.half * 1.5);
  });

  test(`${name}: the bed holds the water and can be waded`, () => {
    for (const { at: [x, z] } of pointsOf(course)) {
      const depth = course.waterAt(x, z)!.level - course.bed(course.plan.dry(x, z), x, z);
      assert.ok(depth > 0.1 && depth < WADES, `${depth.toFixed(2)} m deep at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  });

  test(`${name}: the stone that is drawn and walked on has the bed in it`, () => {
    const places = pointsOf(course).filter((_, index) => index % 9 === 0);
    const wet = places.filter(({ at: [x, z], level }) => groundUnder(x, z, level) < level);
    assert.ok(wet.length > places.length * 0.9, `only ${wet.length} of ${places.length} places hold water`);
  });

  test(`${name}: nothing is sown under the water`, () => {
    for (const { at: [x, z] } of pointsOf(course)) assert.ok(isUnder(course, [x, course.bed(course.plan.dry(x, z), x, z), z]));
    const [{ at: [x, z], level }] = pointsOf(course) as [(typeof lines)[number][number]];
    assert.ok(!isUnder(course, [x, level + 8, z]));
  });
}

test('the way down into the rift ends beside its pool', () => {
  const { at: [x, , z] } = planRoots().way.points.at(-1)!;
  assert.ok(RIFT_RIVER.toBank(x, z) < 45, 'whoever comes down the way does not find the pool');
});

test('the bodies of water are whole, bend without corners and end in a level sheet', () => {
  const { floats, across } = RIVER_MESH;
  for (const { body: { corners, triangles } } of Object.values(caveWaters())) {
    assert.ok(corners.every(Number.isFinite));
    assert.ok(triangles.every((corner: number) => corner * floats < corners.length));
    const sheets = Array.from({ length: corners.length / floats }, (_, corner) => corners[corner * floats + 13]!);
    assert.ok(sheets.includes(STILL_SHEET));
    const river = sheets.findIndex((sheet) => sheet !== STILL_SHEET);
    const ahead = (row: number): readonly [number, number] => [corners[(river + row * (across + 1)) * floats + 4]!, corners[(river + row * (across + 1)) * floats + 6]!];
    const rows = Array.from({ length: 200 }, (_, row) => ahead(row + 6));
    const turns = rows.slice(1).map(([x, z], row) => x * rows[row]![0] + z * rows[row]![1]);
    assert.ok(Math.min(...turns) > Math.cos(0.4), `a bend of ${Math.acos(Math.min(...turns)).toFixed(2)} rad between two sections`);
  }
});

test('the walls stand mirrored for whoever is near and above the water, and for nobody else', () => {
  const { level, at: [x, z] } = RIFT_POOL;
  assert.equal(riftMirror([x, level + 2, z]).share, 1);
  assert.equal(mirroringAt(riftMirror([x, level + 2, z]).radius), 'rift');
  assert.equal(riftMirror([x, level - 1, z]).share, 0);
  assert.equal(riftMirror([x, level + MIRROR_SEEN.rift.above[1], z]).share, 0);
  assert.equal(riftMirror([x, level + 2, 400]).share, 0);
});
