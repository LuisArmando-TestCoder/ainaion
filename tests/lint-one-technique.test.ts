/** @central Holds the rule that every technique of the planets is written once: each home still holds its technique, and a planet that writes one of its own is rejected. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { oneTechnique, TECHNIQUES } from '../lint/one-technique.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'one-technique': oneTechnique } } }, rules: { 'ainaion/one-technique': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename: string): readonly string[] => new Linter().verify(code, config, { filename }).map(({ message }) => message);
const written = (file: string): string => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('the techniques of the planets each have a home that holds them', () => {
  assert.ok(Object.keys(TECHNIQUES).length >= 52);
  for (const [name, { homes, marks }] of Object.entries(TECHNIQUES)) for (const home of homes) assert.ok(marks.some((mark) => mark.test(written(home))), `${home} no longer holds ${name}`);
});

test('a planet that writes a technique of its own is rejected, and is told where to find it', () => {
  const copies = ['fn growthOn(p: vec3f) {}', 'fn airAcross(eye: vec3f) {}', 'var air = marchAtmosphere(p, toward, reach, sun, 0.5);', 'fn waveSlope(p: vec3f) {}', 'fn mossOver(p: vec3f) {}', 'let through = pow(max(dot(-view, sun), 0.0), 4.0);', 'fn terrainShadow(p: vec3f) {}', 'fn mirrorPlace(p: vec3f) {}', 'fn softlyRanged(h: f32) {}', 'fn ripplesAt(place: vec2f) {}', 'fn sporeSize(light: vec3f) {}', 'let faced = middle + (across * corner.x + cross(toEye, across) * corner.y) * wide;'];
  for (const copy of copies) {
    const found = complaints(`export const OWN = \`${copy}\`;`, 'src/engine/world/planets/third.ts');
    assert.equal(found.length, 1, copy);
    assert.match(found[0]!, /Take it from engine\//);
  }
  assert.deepEqual(complaints('export const OWN = `fn hills(up: vec3f) {}`;', 'src/engine/world/planets/third.ts'), []);
});

test('a river that somebody draws by hand is rejected, whichever way it is drawn, and one that is directed is not', () => {
  const drawn = ['const HALL_BROOK = [{ at: [12, 82], half: 7 }, { at: [11, 56], half: 5 }];', 'export function streamMiddle(z) { return z; }', 'const brookHalf = (z) => z;', 'const way = meandering({ toward: [0, 1] });'];
  for (const code of drawn) assert.match(complaints(code, 'src/engine/world/roots/new-brook.ts')[0]!, /"rivers".*water-course/);
  const { marks } = TECHNIQUES.rivers;
  assert.ok(marks.every((mark) => !mark.test(written('engine/world/roots/cave-rivers.ts'))));
});

test('a pass that lights the night by itself is rejected, and one that gives back the light of the sky is not', () => {
  const own = ['const NIGHT_LIGHT = vec3f(0.1, 0.12, 0.3);', 'let light = mix(vec3f(0.05, 0.06, 0.1), skyLight, day);', 'let fill = vec3f(0.2) * frame.nightLight.w;', 'let moonlit = mix(${vec3([0.1, 0.1, 0.2])}, sunny, byDay);'];
  for (const code of own) assert.match(complaints(`export const OWN = \`${code}\`;`, 'src/engine/gpu/shaders/new-thing.wgsl.ts')[0]!, /"night".*night-light/, code);
  assert.deepEqual(complaints('export const OWN = `let light = paint * (sunLight + skyFacing(n, up, sun));`;', 'src/engine/gpu/shaders/new-thing.wgsl.ts'), []);
});
