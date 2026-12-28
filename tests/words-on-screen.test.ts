/** @central The words on the screen: two typefaces and no others, never a shadow behind a letter, no container behind a word or a picture, and no menu button lying over the world. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HOUR_SLIDER, isTap } from '../src/app/hour-slider.ts';

const sources = [...readdirSync('src/app', { recursive: true, encoding: 'utf8' }).filter((file) => /\.(ts|css|html)$/.test(file)).map((file) => `src/app/${file}`), 'preview/laboratory.html'];
const written = sources.map((file) => ({ file, text: readFileSync(file, 'utf8') }));
const page = readFileSync('src/app/index.html', 'utf8');
const look = readFileSync('src/app/look.css', 'utf8');
const LAID_OVER_THE_WORLD = ['data-now', 'id="stats"', 'id="boat"', 'id="glider"', 'id="portal"', 'id="seat"', 'data-line', 'data-tally', 'data-when="walk"', 'data-when="look"'];

test('no letter has a shadow', () => {
  for (const { file, text } of written) assert.doesNotMatch(text, /text-shadow|textShadow/, `${file} puts a shadow behind letters; words lie straight on the world`);
});

test('every word is set in Orbitron or Lexend', () => {
  assert.match(look, /--reads: Lexend, "Lexend Signs", sans-serif; --signs: Orbitron, var\(--reads\);/);
  for (const { file, text } of written) {
    for (const [, family] of text.matchAll(/font-family: ?([^;}]+)/g)) assert.match(family!, /^var\(--(reads|signs)\)$/, `${file} names the typeface ${family}`);
    for (const [, font] of text.matchAll(/[ {]font: ?([^;}`]+)/g)) assert.match(font!, /^inherit$|var\(--(reads|signs)\)$/, `${file} sets its own font: ${font}`);
    assert.doesNotMatch(text, /@font-face|fontFamily|[←→]|&[lr]arr;/, `${file} brings another typeface, or an arrow neither typeface has`);
  }
});

test('no word and no picture lies in a container', () => {
  for (const { file, text } of written) assert.doesNotMatch(text, /data-glass|backdrop-filter|backdropFilter|--plate/, `${file} lays a container behind what is shown; let it lie straight on the world`);
  for (const [rule, selector] of `${page}${look}`.matchAll(/^ *([^{}\n]*(?:\[data-sign\]|#stats|#lesson|\.entries > \*|\.slide-names|\.figures|#sky)) \{[^}]*\}/gm)) assert.doesNotMatch(rule, /background|border(?!-box)|box-shadow/, `${selector} draws a container`);
});

test('every word over the world is marked as a sign, and no line runs under it', () => {
  for (const place of LAID_OVER_THE_WORLD) assert.match(page.match(new RegExp(`<[a-z]+ [^>]*${place}[^>]*>`))?.[0] ?? '', /data-sign/, `${place} is not marked as a sign`);
  assert.equal((page.match(/data-mark="(rock|toward|home)"><b data-sign>/g) ?? []).length, 3, 'a distance in flight is not marked as a sign');
  assert.match(page, /\[data-sign\]:hover \{ text-decoration: none; \}/);
});

test('no button lies over the world to open the menu, and a tap on the hour opens it', () => {
  assert.doesNotMatch(page, /id="open"|data-picture="menu"|>Menu</);
  const { reach, milliseconds } = HOUR_SLIDER.tap;
  assert.ok(isTap(0, 80));
  assert.ok(!isTap(reach + 1, 80), 'a drag opened the menu');
  assert.ok(!isTap(0, milliseconds + 1), 'holding time still opened the menu');
});
