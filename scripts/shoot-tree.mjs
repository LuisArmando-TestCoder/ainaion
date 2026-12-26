/** @central Photographs the tree of light from set places: `node scripts/shoot-tree.mjs <folder> [views] [hour]`. A view stands `out` metres from the trunk along the ground and `up` metres over it, and looks at the point `looks` metres up the trunk. */
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { planetGround } from '../src/engine/physics/index.ts';
import { buildPlanet, inTreeFrame, treeSiteOn, WORLD_SEED } from '../src/engine/world/index.ts';

const VIEWS = {
  menu: undefined,
  crown: { out: 260, up: 60, looks: 190 },
  whole: { out: 900, up: 330, looks: 250 },
  under: { out: 26, up: 2, looks: 110 },
  above: { out: 420, up: 900, looks: 200 },
  planet: { out: 1500, up: -150, looks: -100 },
};
const SIZE = { width: 960, height: 600 };
const SETTLES = 3;

const [folder = 'dist/tree', asked = Object.keys(VIEWS).join(','), hour] = process.argv.slice(2);
const site = treeSiteOn(WORLD_SEED, planetGround(buildPlanet(WORLD_SEED)));
await mkdir(folder, { recursive: true });
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => console.log(`[console] ${message.text()}`));
page.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await page.evaluate((when) => {
  window.ainaion.advance(1);
  document.querySelector('[data-place="tree"]').click();
  if (when) document.querySelector(`[data-hour="${when}"]:not([data-place])`).click();
  window.ainaion.advance(2);
}, hour);
for (const name of asked.split(',')) {
  const view = VIEWS[name];
  const [eye, target] = view ? [inTreeFrame(site, [view.out, view.up, 0]), inTreeFrame(site, [0, view.looks, 0])] : [null, undefined];
  const picture = await page.evaluate(async (from, toward, settles, { width, height }) => {
    window.ainaion.watchFrom(from, toward);
    for (let frame = 0; frame < settles; frame++) {
      window.ainaion.advance(1 / 30);
      await window.ainaion.capture(width, height);
    }
    return window.ainaion.capture(width, height);
  }, eye, target, SETTLES, SIZE);
  await writeFile(`${folder}/${name}.png`, Buffer.from(picture.split(',')[1], 'base64'));
  console.log(`${name}, ${process.uptime().toFixed(0)} s in`);
}
await browser.close();
server.closeAllConnections();
server.close();
