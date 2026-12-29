/** @central The writing engine knows no place of the world. Here it is given shapes that no world has, told only what is solid, what is taken and where people stand, and it must find room by itself or leave them bare. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cross, dot, type Vec3 } from '../src/engine/math/index.ts';
import { isBefore, rulesWith, type WallContext, writeOnBareWalls, type Writing, WRITING_RULES } from '../src/engine/world/index.ts';

const MESSAGE = 'Rememora qui tu es';
const SPELLED = MESSAGE.toLowerCase().replaceAll(' ', '');
const context = (isSolid: WallContext['isSolid'], own: Partial<WallContext> = {}): WallContext => ({ isSolid, isTaken: () => false, readers: [[0, 0, 0]], isMirrored: false, ...own });
const middlesOf = ({ signs }: Writing): readonly Vec3[] => signs.map(({ at, size }) => [at[0], at[1] + size / 2, at[2]]);

const SHAPES: Readonly<Record<string, WallContext['isSolid']>> = {
  'a square room': ([x, y, z]) => Math.max(Math.abs(x), Math.abs(z)) > 5 || y < 0 || y > 4,
  'a round tower': ([x, y, z]) => Math.hypot(x, z) > 6 || y < 0,
  'a wall that stands askew': ([x, y, z]) => x * 0.8 + z * 0.6 > 6 || y < 0,
  'a rugged cave': ([x, y, z]) => Math.hypot(x, z) + 0.1 * Math.sin(3 * x + 2 * y) * Math.cos(2.5 * z) > 7 || y < 0,
  'a street between two houses': ([x, y]) => Math.abs(x) > 4 || y < 0,
};

for (const [name, isSolid] of Object.entries(SHAPES)) {
  test(`${name}: the text is whole, stands on the wall, and reads the right way round`, () => {
    const [writing] = writeOnBareWalls(MESSAGE, context(isSolid));
    assert.ok(writing, 'no room was found');
    assert.equal(writing.signs.map(({ sign }) => sign.at(-1)).join(''), SPELLED);
    writing.signs.forEach(({ across, up, out }, index) => {
      const [x, y, z] = middlesOf(writing)[index]!;
      const at = (metres: number): Vec3 => [x + out[0] * metres, y, z + out[2] * metres];
      assert.ok(isSolid(at(-0.3)) && !isSolid(at(0.02)) && !isSolid(at(1.5)));
      assert.ok(dot(cross(up, out), across) > 0.999);
    });
  });
}

test('it leaves doors, windows and pillars alone, wherever they are', () => {
  const hasDoor = (z: number): boolean => Math.abs(z) < 1;
  const isPillar = (x: number, z: number): boolean => Math.hypot(x - 4, z - 4) < 0.4;
  const isSolid = ([x, y, z]: Vec3): boolean => (x > 5 && x < 5.5 && !hasDoor(z)) || isPillar(x, z) || y < 0;
  const readers = Array.from({ length: 13 }, (_, index): Vec3 => [0, 0, index * 2 - 12]);
  const written = writeOnBareWalls(MESSAGE, context(isSolid, { readers }), rulesWith({ most: 9, apart: 4 }));
  assert.ok(written.length > 1);
  for (const [, , z] of written.flatMap(middlesOf)) assert.ok(Math.abs(z) > 1.2 && Math.abs(z - 4) > 0.5, `a sign at ${z.toFixed(1)}`);
});

test('nothing stands between the reader and the text, however far from the wall it stands', () => {
  const isPillar = (x: number, z: number): boolean => Math.hypot(x - 4, z - 0.8) < 0.3;
  const isSolid = ([x, y, z]: Vec3): boolean => x > 9 || isPillar(x, z) || y < 0;
  assert.ok(writeOnBareWalls(MESSAGE, context(([x, y]) => x > 9 || y < 0)).length === 1);
  assert.deepEqual(writeOnBareWalls(MESSAGE, context(isSolid), rulesWith({ bearings: 1, seed: 1 })), []);
});

test('what is taken stays free, and a full wall gets nothing', () => {
  const isSolid = SHAPES['a square room']!;
  const isTaken = ([x]: Vec3): boolean => x > -4.5;
  const [writing] = writeOnBareWalls(MESSAGE, context(isSolid, { isTaken }));
  assert.ok(writing && middlesOf(writing).every((spot) => !isTaken(spot)));
  assert.deepEqual(writeOnBareWalls(MESSAGE, context(isSolid, { isTaken: () => true })), []);
  assert.deepEqual(writeOnBareWalls(MESSAGE, context(([, y]) => y < 0)), []);
});

test('where a wall is short the letters grow smaller, and where it is too short nothing is written', () => {
  const sizeOn = (long: number): number | undefined => writeOnBareWalls(MESSAGE, context(([x, y, z]) => (x > 5 && Math.abs(z) < long / 2) || y < 0))[0]?.signs[0]!.size;
  assert.deepEqual([20, 3.4, 1].map(sizeOn), [WRITING_RULES.letters[0], WRITING_RULES.letters[1], undefined]);
});

test('the seed alone decides which walls carry it, and writings keep apart', () => {
  const readers = Array.from({ length: 40 }, (_, index): Vec3 => [0, 0, index * 5]);
  const along = (seed: number): readonly Writing[] => writeOnBareWalls(MESSAGE, context(SHAPES['a street between two houses']!, { readers }), rulesWith({ most: 4, apart: 20, seed }));
  assert.deepEqual(along(1), along(1));
  assert.notDeepEqual(along(1), along(2));
  const spots = along(1).map(({ centre }) => centre);
  assert.equal(spots.length, 4);
  spots.forEach((one, index) => spots.slice(index + 1).forEach((other) => assert.ok(Math.hypot(one[0] - other[0], one[2] - other[2]) > 20)));
});

test('in a mirrored frame the line runs the other way', () => {
  const [writing] = writeOnBareWalls(MESSAGE, context(SHAPES['a round tower']!, { isMirrored: true }));
  for (const { across, up, out } of writing!.signs) assert.ok(dot(cross(up, out), across) < -0.999);
});

test('whoever plants later can ask what lies before a writing', () => {
  const [writing] = writeOnBareWalls(MESSAGE, context(SHAPES['a square room']!));
  const { centre, out } = writing!;
  const at = (metres: number): Vec3 => [centre[0] + out[0] * metres, centre[1], centre[2] + out[2] * metres];
  assert.ok(isBefore(writing!, at(0.3), { margin: 0.2, before: 0.6 }));
  assert.ok(!isBefore(writing!, at(2), { margin: 0.2, before: 0.6 }));
});
