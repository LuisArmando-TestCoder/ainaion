/** @central Stands in the woods of a round planet, on a real graphics card. Fails when a shader or a draw is refused, when nothing is drawn, or when a view costs more triangles than it may. Give a folder to keep the pictures. */
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const MOST_TRIANGLES = 2500000;
const SIZE = [960, 420];
const SIGHTS = {
  forest: { wood: 'storybook forest', metresIn: 40, metresUp: 1.7, turn: 0.4, pitch: 0.06 },
  oak: { wood: 'storybook forest', metresIn: 40, metresUp: 1.7, turn: 0, pitch: -0.14, metresFromOak: 6 },
  frontier: { wood: 'storybook forest', metresIn: 4, metresUp: 1.7, turn: 2.4, pitch: 0.04 },
  valley: { wood: 'golden valley', metresIn: 30, metresUp: 7, turn: 1.2, pitch: -0.05 },
  thicket: { wood: 'golden valley', shows: 'thicket', metresIn: 20, metresUp: 1.7, turn: 0, pitch: 0.16 },
  pushedThicket: { wood: 'storybook forest', shows: 'thicket', metresIn: 12, metresUp: 1.7, turn: 0, pitch: 0.16, beingAhead: 7 },
  forestThicket: { wood: 'storybook forest', shows: 'thicket', metresIn: 12, metresUp: 1.7, turn: 0, pitch: 0.16 },
  upright: { wood: 'misty coast', shows: 'nursery', metresIn: 30, metresUp: 1.7, turn: 0.4, pitch: 0.12, kinds: ['goldenCane', 'dewdrop', 'fern'], away: 5 },
  bowed: { wood: 'misty coast', shows: 'nursery', metresIn: 30, metresUp: 1.7, turn: 0.4, pitch: 0.12, kinds: ['goldenCane', 'dewdrop', 'fern'], away: 5, beingAhead: 7, beingBeside: 0.6 },
  passedPalm: { wood: 'misty coast', shows: 'nursery', metresIn: 30, metresUp: 1.7, turn: 0.4, pitch: 0.12, kinds: ['goldenCane', 'dewdrop', 'fern'], away: 5, beingAhead: 5, beingBeside: -2.8 },
  nursery: { wood: 'misty coast', shows: 'nursery', metresIn: 30, metresUp: 2.2, turn: 0.4, pitch: 0.04 },
  coast: { wood: 'misty coast', metresIn: 30, metresUp: 4, turn: 4, pitch: 0 },
};
const [folder, asked] = process.argv.slice(2);

const bundle = await build({ entryPoints: ['verify/woods-stage.ts'], bundle: true, format: 'esm', write: false, outdir: 'verify-out', loader: { '.bin': 'binary' } });
const server = createServer((_, response) => response.end(`<!doctype html><script type="module">${bundle.outputFiles[0].text}</script>`));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ protocolTimeout: 600000, executablePath: browserPath(), headless: 'new', args: browserArgs });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`page: ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.woodsStage !== undefined);
let failed = false;
for (const [name, sight] of Object.entries(SIGHTS).filter(([name]) => !asked || asked.split(',').includes(name))) {
  const { png, triangles, errors, sown } = await page.evaluate((from, size) => window.woodsStage.photograph(from, ...size), sight, SIZE);
  const isOk = errors.length === 0 && triangles > 0 && triangles <= MOST_TRIANGLES;
  failed ||= !isOk;
  console.log(`${isOk ? 'ok' : 'FAIL'} ${name}: ${sown} plants sown, ${Math.round(triangles)} triangles${errors.slice(0, 3).map((error) => `\n  ${error.slice(0, 700)}`).join('')}`);
  if (!folder) continue;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, `${name}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
await browser.close();
server.closeAllConnections();
server.close();
process.exit(failed ? 1 : 0);
