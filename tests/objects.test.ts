/** @central Holds the list of objects (lint/objects.js) to O's rule: whatever is new goes through the skills, and what still owes them only becomes less. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { parser } from 'typescript-eslint';
import { oneElement } from '../lint/one-element.js';
import { type ObjectGroup, SKILLS } from '../lint/objects.js';
import { emptyClaims, newlyOwed, wronglyExcused } from '../scripts/skills-owed.mjs';

const config = [{ files: ['**/*.ts'], languageOptions: { parser }, plugins: { ainaion: { rules: { 'one-element': oneElement } } }, rules: { 'ainaion/one-element': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, file: string): number => new Linter().verify(code, config, { filename: `src/engine/${file}` }).length;

const SHED: ObjectGroup = { where: 'By a path.', paintedBy: ['timber'], builtIn: ['world/shed.ts'], things: ['rake'] };
const listOf = (shed: ObjectGroup) => ({ OBJECTS: { shed }, SKILLS });

test('a thing that stands on no list is refused, in every way a thing gets its name', () => {
  assert.equal(complaints("standing('throne', seat);", 'world/hotel/hotel-pieces.ts'), 1);
  assert.equal(complaints("standing('chair', seat);", 'world/hotel/hotel-pieces.ts'), 0);
  assert.equal(complaints("blockOf('obelisk', at, []);", 'world/airship/airship-halls.ts'), 1);
  assert.equal(complaints("const piece = { name: 'cradle', solids: [] };", 'world/chalet/chalet-furniture.ts'), 1);
  assert.equal(complaints('export const ROCK_KINDS = { mesa: {}, arch: {} } as const;', 'world/rock-shapes.ts'), 1);
  assert.equal(complaints("export const GARDEN_OBJECT_KINDS = ['bench', 'sundial'] as const;", 'world/garden-objects.ts'), 1);
});

test('a file that builds something is refused until it is listed', () => {
  assert.equal(complaints('export const windmill = 1;', 'mesh/windmill.ts'), 1);
  assert.equal(complaints('gardenPart(lathe(profile, 9), paint);', 'world/windmill.ts'), 1);
  assert.equal(complaints('export const tide = 1;', 'world/tide.ts'), 0);
});

test('a new thing may not owe a skill, and an old one may go on owing it', () => {
  const before = listOf(SHED);
  assert.deepEqual(newlyOwed(before, before), []);
  assert.equal(newlyOwed(before, listOf({ ...SHED, things: ['rake', 'spade'] })).length, SKILLS.length);
  assert.deepEqual(newlyOwed(before, listOf({ ...SHED, things: ['rake', 'spade'], skin: { layeredWgsl: ['spade'] }, shape: { layLimb: ['spade'] }, body: { limbBody: ['spade'] } })), []);
});

test('what has been through a skill cannot fall back', () => {
  const worn = { ...SHED, skin: { layeredWgsl: ['rake'] } };
  assert.equal(newlyOwed(listOf(worn), listOf(SHED)).length, 1);
});

test('a skill that nobody takes from the engine is refused', () => {
  const worn = { shed: { ...SHED, skin: { layeredWgsl: ['rake'] } } };
  assert.equal(emptyClaims(worn, () => ['const plain = 1;']).length, 1);
  assert.deepEqual(emptyClaims(worn, () => ['layeredWgsl(WOOD)']), []);
});

test('only what has no outline may begin to ask for less', () => {
  const before = listOf(SHED);
  assert.deepEqual(wronglyExcused(before, before), []);
  assert.equal(wronglyExcused(before, listOf({ ...SHED, asks: [] })).length, SKILLS.length);
  assert.deepEqual(wronglyExcused(before, listOf({ ...SHED, paintedBy: ['golden-mist'], asks: [] })), []);
});
