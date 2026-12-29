/** @central Holds that every type of thing in the worlds is drawn by one system: the lists of what still stands apart only shrink, every file they name still draws, and a new file that draws under no type is refused. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { BIOME_RULES } from '../src/engine/world/biome-rules.ts';
import { DRAWS, ELEMENTS, elementsOf, oneElement, pieceOf } from '../lint/one-element.js';

const STILL_APART = { ground: 1, carvedStone: 2, rocks: 2, trees: 8, grass: 2, flowers: 4, runningWater: 3, stillWater: 3, mist: 2, clouds: 1, sky: 1, lamps: 3, masonry: 3, timber: 1, rooms: 5, writing: 2 } as const;

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'one-element': oneElement } } }, rules: { 'ainaion/one-element': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename: string): readonly string[] => new Linter().verify(code, config, { filename }).map(({ message }) => message);

const drawing = ['src/engine/gpu', 'src/engine/gpu/shaders'].flatMap((folder) => readdirSync(folder).filter((file) => file.endsWith('.ts')).map((file) => `${folder}/${file}`)).filter((file) => DRAWS.test(readFileSync(file, 'utf8')));

test('what is still drawn apart from the system of its type only shrinks, and the number here shrinks with it', () => {
  const apart = Object.fromEntries(Object.entries(ELEMENTS).filter(([, system]) => system.apart.length > 0).map(([element, system]) => [element, system.apart.length]));
  assert.deepEqual(apart, STILL_APART);
});

test('every file that draws belongs to a type, and every file a type names still draws', () => {
  const pieces = drawing.map((file) => pieceOf(file)!);
  assert.deepEqual(pieces.filter((piece) => elementsOf(piece).length === 0), []);
  assert.deepEqual(Object.values(ELEMENTS).flatMap(({ home, apart }) => [...home, ...apart]).filter((piece) => !pieces.includes(piece)), []);
});

test('the files of a home that share one core all take it from there', () => {
  const shaderOf = (piece: string): string | undefined => drawing.find((file) => file.endsWith(`/${piece}.wgsl.ts`));
  const missing = Object.values(ELEMENTS).flatMap(({ home, shares }) => (shares === undefined ? [] : home.flatMap((piece) => shaderOf(piece) ?? []).filter((file) => !shares.some((shared) => new RegExp(`\\$\\{.*\\b${shared}\\b`).test(readFileSync(file, 'utf8'))))));
  assert.deepEqual(missing, []);
});

test('every type says why it collides with nothing, and one that says it is sown by rules has them', () => {
  const ruled = Object.values(BIOME_RULES).flatMap(({ elements }) => Object.keys(elements));
  assert.deepEqual(Object.entries(ELEMENTS).filter(([, { body, sown }]) => (body === 'rules') !== (sown !== undefined) || (sown !== undefined && !ruled.includes(sown))), []);
});

test('no file is both the home of a type and apart from it', () => {
  assert.deepEqual(Object.entries(ELEMENTS).filter(([, { home, apart }]) => home.length === 0 || home.some((piece) => apart.includes(piece))), []);
});

test('a second system for something the worlds already have is refused, and is told where the first one is', () => {
  const [found] = complaints('export const MANGROVE = `@vertex fn stands() {}`;', 'src/engine/gpu/shaders/mangrove.wgsl.ts');
  assert.match(found!, /lint\/one-element\.js/);
  assert.deepEqual(complaints('export const SHARED = `fn leans() {}`;', 'src/engine/gpu/shaders/leans.wgsl.ts'), []);
});
