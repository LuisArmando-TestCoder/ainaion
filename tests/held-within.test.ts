/** @central Nothing on the graphics card may be written or drawn past the end of the room it was given. Whoever counts things into a list on the card turns the one too many away and takes it off the count again, because the count is also how many are drawn. A buffer that grows stops at what the card can hold and says so. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grownBytes } from '../src/engine/gpu/growing-buffer.ts';
import { COMPARED } from '../verify/compared-planets.ts';
import { shadersOf } from '../verify/shader-sources.ts';

const COUNTED_IN = /let \w+ = atomicAdd\([^\n]*/g;
const TURNED_AWAY = /^let (\w+) = atomicAdd\((&\w+\[[^\n]+\]), 1u\);\n\s*if \(\1 >= [A-Z_]+\) \{\n\s*atomicSub\(\2, 1u\);\n\s*return;\n\s*\}/;
const MEBIBYTE = 1 << 20;

const overflowing = (code: string): readonly string[] => [...code.matchAll(COUNTED_IN)].filter(({ index }) => !TURNED_AWAY.test(code.slice(index))).map(([line]) => line);

for (const [planet, recipe] of Object.entries(COMPARED)) {
  test(`no list on the graphics card of the ${planet} planet takes more than it has room for`, () => {
    const shaders = Object.entries(shadersOf({ recipe, seed: 7 }));
    assert.ok(shaders.some(([, code]) => code.includes('atomicAdd')));
    assert.deepEqual(shaders.flatMap(([shader, code]) => overflowing(code).map((line) => `${shader}: ${line}`)), []);
  });
}

test('a list without an end is found out', () => {
  assert.equal(overflowing('  let index = atomicAdd(&count[0], 1u);\n  chosen[index] = instance;').length, 1);
});

test('a buffer grows in steps, and never past what the card can hold', () => {
  assert.equal(grownBytes(1, 128 * MEBIBYTE), 1 << 15);
  assert.equal(grownBytes(3 * MEBIBYTE, 128 * MEBIBYTE), 4 * MEBIBYTE);
  assert.equal(grownBytes(70 * MEBIBYTE, 100 * MEBIBYTE), 100 * MEBIBYTE);
  assert.throws(() => grownBytes(129 * MEBIBYTE, 128 * MEBIBYTE), /at most/);
});
