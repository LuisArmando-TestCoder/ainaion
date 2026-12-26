/** @central Photographs an open portal from in front of it, and the land behind it from just inside the other door, so the two can be laid side by side. Give it a folder, the metres to stand from the portal and the size of the picture. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'through-portal', distances = '4', size = '696x518', place = 'portal', hour = ''] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const SETTLES = 3;
const TREES_GROW_SECONDS = 14;
await mkdir(folder, { recursive: true });
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
page.on('console', (message) => message.text().startsWith('The AudioContext') || console.log(`[console] ${message.text()}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 600000 });
const shoot = (metres, isBeyond) => page.evaluate(async (away, beyond, wide, high, settles) => {
  const { ainaion } = window;
  const { near, far } = ainaion.state().doors;
  const from = beyond ? far : near;
  const at = (ahead, aside, above) => from.origin.map((value, axis) => value + from.normal[axis] * ahead + from.right[axis] * aside + from.up[axis] * above);
  ainaion.standAt(at(beyond ? 3 : away, 1.9, 0), from.normal.map((value) => (beyond ? value : -value)));
  ainaion.advance(0.5);
  ainaion.watchFrom(at(beyond ? 0.1 : away, 0, 0.2), at(beyond ? 9 : 0, 0, 0.1));
  for (let frame = 1; frame < settles; frame++) await ainaion.capture(wide, high);
  return ainaion.capture(wide, high);
}, metres, isBeyond, width, height, SETTLES);
await page.evaluate((wanted, at, grows) => {
  window.ainaion.advance(1);
  document.querySelector(`[data-place="${wanted}"]`)?.click();
  window.ainaion.advance(1);
  if (at) document.querySelector(`[data-hour="${at}"]:not([data-place])`).click();
  window.ainaion.advance(grows);
}, place, hour, TREES_GROW_SECONDS);
for (const metres of distances.split(',').map(Number)) {
  const image = await shoot(metres, false);
  await writeFile(`${folder}/${metres}m.png`, Buffer.from(image.split(',')[1], 'base64'));
}
const image = await shoot(0, true);
await writeFile(`${folder}/beyond.png`, Buffer.from(image.split(',')[1], 'base64'));
await browser.close();
server.closeAllConnections();
server.close();
