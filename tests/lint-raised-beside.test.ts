/** @central Holds that no mesh is built while a picture waits, however many functions lie between, and that the list of files that still do so only shrinks. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { parser } from 'typescript-eslint';
import { raisedBeside, STILL_BUILDING } from '../lint/raised-beside.js';

const MOST_STILL_BUILDING = 1;
const config = [{ files: ['**/*.ts'], languageOptions: { parser }, plugins: { ainaion: { rules: { 'raised-beside': raisedBeside } } }, rules: { 'ainaion/raised-beside': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string): number => new Linter().verify(`import { barnMesh } from '../mesh/barn.ts';\n${code}`, config, { filename: 'src/engine/gpu/barn-pass.ts' }).length;

test('the files that still build inside a picture only become fewer, and each one listed still does', () => {
  assert.equal(STILL_BUILDING.length, MOST_STILL_BUILDING);
  STILL_BUILDING.forEach((piece) => {
    const written = readFileSync(`src/engine/gpu/${piece}.ts`, 'utf8');
    assert.ok(new Linter().verify(written, config, { filename: 'src/engine/gpu/barn-pass.ts' }).length > 0, `${piece} no longer builds inside a picture: take it off the list`);
  });
});

test('a mesh built inside a picture is refused, also behind other functions and in lists of work', () => {
  assert.equal(complaints('export const pass = () => ({ draw: () => barnMesh() });'), 1);
  assert.equal(complaints('export function pass() { const build = () => barnMesh(); const some = () => build(); return { draw: () => some() }; }'), 1);
  assert.equal(complaints('export function pass() { const work = [() => barnMesh()]; return { upload: () => work.shift()() }; }'), 1);
});

test('a mesh built when the pass is made, or asked for by name, is fine', () => {
  assert.equal(complaints('export function pass() { const barn = barnMesh(); return { draw: () => barn.length }; }'), 0);
  assert.equal(complaints("export const pass = (raise) => ({ draw: () => raise({ raises: 'barn' }) });"), 0);
});

test('looking for room for words on a wall is work of a thread as well', () => {
  assert.equal(new Linter().verify("import { refrainOnRuin } from '../world/clues/refrain.ts';\nexport const pass = (plan) => ({ upload: () => refrainOnRuin(plan) });", config, { filename: 'src/engine/gpu/barn-pass.ts' }).length, 1);
});
