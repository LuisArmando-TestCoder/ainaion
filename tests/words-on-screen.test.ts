/** @central The words on the screen: two typefaces and no others, never a shadow behind a letter, a plate dark enough to read them over white sand, and no menu button lying over the world. */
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
const LAID_OVER_THE_WORLD = ['#boat', '#glider', '#portal', '#seat', '#invitation p', '#farewell', '#journey [data-tally]', '#stats', '#marks [data-words]::after'];

test('no letter has a shadow', () => {
  for (const { file, text } of written) assert.doesNotMatch(text, /text-shadow|textShadow/, `${file} puts a shadow behind letters; lay them on var(--plate) instead`);
});

test('every word is set in Orbitron or Lexend', () => {
  assert.match(look, /--reads: Lexend, "Lexend Signs", sans-serif; --signs: Orbitron, var\(--reads\);/);
  for (const { file, text } of written) {
    for (const [, family] of text.matchAll(/font-family: ?([^;}]+)/g)) assert.match(family!, /^var\(--(reads|signs)\)$/, `${file} names the typeface ${family}`);
    for (const [, font] of text.matchAll(/[ {]font: ?([^;}`]+)/g)) assert.match(font!, /^inherit$|var\(--(reads|signs)\)$/, `${file} sets its own font: ${font}`);
    assert.doesNotMatch(text, /@font-face|fontFamily|[←→]|&[lr]arr;/, `${file} brings another typeface, or an arrow neither typeface has`);
  }
});

const light = (channel: number): number => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);

test('white words on their plate can be read over white sand', () => {
  const [red, green, blue, strength] = look.match(/--plate: rgba\(([^)]+)\)/)![1]!.split(',').map(Number) as [number, number, number, number];
  const [r, g, b] = [red, green, blue].map((channel) => light((channel * strength + 255 * (1 - strength)) / 255)) as [number, number, number];
  assert.ok(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= LEAST_CONTRAST);
  const plated = page.split('\n').find((line) => line.includes('border-radius: 1.1em; background: var(--plate)')) ?? '';
  for (const words of LAID_OVER_THE_WORLD) assert.ok(plated.includes(words.split(' ')[0]!), `${words} has no plate`);
  for (const words of ['#hour [data-now]', '#lesson', '#journey [data-line]']) assert.match(page.split('\n').find((line) => line.trim().startsWith(`${words} {`)) ?? '', /background: [^;]*var\(--plate\)/, `${words} has no plate`);
});

const filmic = (light: number): number => (light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14);

test('white words on the menu glass can be read over the brightest ground, on a lit entry too', () => {
  const lit = GLASS.litLight * GLASS.gloss * FINISH.exposure;
  assert.ok(1.05 / (filmic((GLASS.brightest + lit) * FINISH.eyeBrightest) + 0.05) >= LEAST_CONTRAST);
});

test('no button lies over the world to open the menu, and a tap on the hour opens it', () => {
  assert.doesNotMatch(page, /id="open"|data-picture="menu"|>Menu</);
  const { reach, milliseconds } = HOUR_SLIDER.tap;
  assert.ok(isTap(0, 80));
  assert.ok(!isTap(reach + 1, 80), 'a drag opened the menu');
  assert.ok(!isTap(0, milliseconds + 1), 'holding time still opened the menu');
});
