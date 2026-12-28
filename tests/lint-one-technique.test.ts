/** @central Holds the rule that every technique of the planets is written once: each home still holds its technique, a planet that writes one of its own is rejected, and a file that is waiting to be emptied still has something to empty, so the list can only grow shorter. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { oneTechnique, TECHNIQUES } from '../lint/one-technique.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'one-technique': oneTechnique } } }, rules: { 'ainaion/one-technique': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename: string): readonly string[] => new Linter().verify(code, config, { filename }).map(({ message }) => message);
const written = (file: string): string => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('the ten techniques of a planet each have a home that holds them', () => {
  assert.equal(Object.keys(TECHNIQUES).length, 10);
  for (const [name, { homes, marks }] of Object.entries(TECHNIQUES)) for (const home of homes) assert.ok(marks.some((mark) => mark.test(written(home))), `${home} no longer holds ${name}`);
});

test('a planet that writes a technique of its own is rejected, and is told where to find it', () => {
  const copies = ['fn waveSlope(p: vec3f) {}', 'fn mossOver(p: vec3f) {}', 'let through = pow(max(dot(-view, sun), 0.0), 4.0);', 'fn terrainShadow(p: vec3f) {}', 'fn mirrorPlace(p: vec3f) {}', 'fn softlyRanged(h: f32) {}'];
  for (const copy of copies) {
    const found = complaints(`export const OWN = \`${copy}\`;`, 'src/engine/world/planets/third.ts');
    assert.equal(found.length, 1, copy);
    assert.match(found[0]!, /Take it from engine\//);
  }
  assert.deepEqual(complaints('export const OWN = `fn hills(up: vec3f) {}`;', 'src/engine/world/planets/third.ts'), []);
});

test('a file leaves the waiting list as soon as it holds no copy', () => {
  for (const [name, { awaits = [], marks }] of Object.entries(TECHNIQUES)) for (const file of awaits) assert.ok(marks.some((mark) => mark.test(written(file))), `${file} no longer copies ${name}: take it off the list`);
});
