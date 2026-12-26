/** @central The words on the screen: two typefaces and no others, never a shadow behind a letter, the menu's liquid glass under every word over the world, and no menu button lying over the world. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HOUR_SLIDER, isTap } from '../src/app/hour-slider.ts';
import { FINISH } from '../src/engine/gpu/shaders/finish.wgsl.ts';
import { GLASS } from '../src/engine/gpu/shaders/glass.wgsl.ts';

const sources = [...readdirSync('src/app', { recursive: true, encoding: 'utf8' }).filter((file) => /\.(ts|css|html)$/.test(file)).map((file) => `src/app/${file}`), 'preview/laboratory.html'];
const written = sources.map((file) => ({ file, text: readFileSync(file, 'utf8') }));
const page = readFileSync('src/app/index.html', 'utf8');
const look = readFileSync('src/app/look.css', 'utf8');
const LEAST_CONTRAST = 4.5;
const WIDEST_BORDER = 0.5;
const LAID_OVER_THE_WORLD = ['data-now', 'id="stats"', 'id="boat"', 'id="glider"', 'id="portal"', 'id="seat"', 'data-line', 'data-tally', 'data-when="walk"', 'data-when="look"'];

test('no letter has a shadow', () => {
  for (const { file, text } of written) assert.doesNotMatch(text, /text-shadow|textShadow/, `${file} puts a shadow behind letters; lay them on glass with data-glass and data-sign instead`);
});

test('every word is set in Orbitron or Lexend', () => {
  assert.match(look, /--reads: Lexend, "Lexend Signs", sans-serif; --signs: Orbitron, var\(--reads\);/);
  for (const { file, text } of written) {
    for (const [, family] of text.matchAll(/font-family: ?([^;}]+)/g)) assert.match(family!, /^var\(--(reads|signs)\)$/, `${file} names the typeface ${family}`);
    for (const [, font] of text.matchAll(/[ {]font: ?([^;}`]+)/g)) assert.match(font!, /^inherit$|var\(--(reads|signs)\)$/, `${file} sets its own font: ${font}`);
    assert.doesNotMatch(text, /@font-face|fontFamily|[←→]|&[lr]arr;/, `${file} brings another typeface, or an arrow neither typeface has`);
  }
});

test('every word that lies over the world lies on glass, and never on a flat plate', () => {
  for (const { file, text } of written) assert.doesNotMatch(text, /--plate/, `${file} paints a plate; use data-glass and data-sign instead`);
  for (const place of LAID_OVER_THE_WORLD) {
    const tag = page.match(new RegExp(`<[a-z]+ [^>]*${place}[^>]*>`))?.[0] ?? '';
    assert.match(tag, /data-glass="card"/, `${place} has no glass`);
    assert.match(tag, /data-sign/, `${place} is not marked as a sign, so its glass is missing while the menu is closed`);
  }
  assert.equal((page.match(/data-mark="(rock|toward|home)"><b data-glass="card" data-sign>/g) ?? []).length, 3, 'a distance in flight has no glass');
});

const filmic = (light: number): number => (light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14);

test('white words on the menu glass can be read over the brightest ground, on a lit entry too', () => {
  const lit = GLASS.litLight * GLASS.gloss * FINISH.exposure;
  assert.ok(1.05 / (filmic((GLASS.brightest + lit) * FINISH.eyeBrightest) + 0.05) >= LEAST_CONTRAST);
});

test('the glass has a hairline for a border, and no line runs under words over the world', () => {
  assert.ok(GLASS.edgeWide <= WIDEST_BORDER);
  assert.match(page, /\[data-sign\]:hover \{ text-decoration: none; \}/);
  assert.doesNotMatch(page, /--held|\[data-line\] \{[^}]*background/);
});

test('no button lies over the world to open the menu, and a tap on the hour opens it', () => {
  assert.doesNotMatch(page, /id="open"|data-picture="menu"|>Menu</);
  const { reach, milliseconds } = HOUR_SLIDER.tap;
  assert.ok(isTap(0, 80));
  assert.ok(!isTap(reach + 1, 80), 'a drag opened the menu');
  assert.ok(!isTap(0, milliseconds + 1), 'holding time still opened the menu');
});
