/** @central Opens a real browser with every line picture of the menu and the laboratory ready to draw, switched on and, for the switches, switched off. */
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { lineModels } from './line-models.mjs';

const ENTRY = `
import menu from './assets/line-models.bin';
import laboratory from './assets/laboratory-models.bin';
import { drawLines, unpackLineModels } from './src/app/pictures/line-models.ts';
import { elapsedMilliseconds } from './src/engine/clock/index.ts';
window.elapsedMilliseconds = elapsedMilliseconds;
const moment = { on: 1, hour: 15, pace: 0.6 };
window.pictures = [menu, laboratory].flatMap((bytes) => [...unpackLineModels(bytes).values()]).flatMap((model) => (model.name.startsWith('cheat') ? [1, 0] : [1]).map((on) => ({
  name: on ? model.name : model.name + ' off',
  isHeld: model.beat !== 'time',
  paint: (pen, side, seconds) => drawLines(pen, side, model, { ...moment, on, seconds }),
})));
`;

export async function openPictures() {
  const { outputFiles } = await build({ stdin: { contents: ENTRY, resolveDir: process.cwd() }, bundle: true, format: 'iife', target: 'es2022', loader: { '.bin': 'binary' }, plugins: [lineModels], write: false });
  const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs });
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
  await page.addScriptTag({ content: outputFiles[0].text });
  return { page, close: () => browser.close() };
}
