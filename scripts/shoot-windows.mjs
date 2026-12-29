/** @central Pictures of a village or a hotel in the wall of the rift on their small stage, preview/windows.ts. `node scripts/shoot-windows.mjs <folder> <place> <views> [width] [height]`, where the place is `village` or the name of a hotel, and a view one of VIEWS, or in a hotel one of `viewsOf` or the name of a cell, seen from a corner of it; add `+` for the other corner. Fails when a shader is refused. */
import puppeteer from 'puppeteer-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { browserArgs, browserPath } from './browser-path.mjs';
import { bundled } from './bundling.mjs';
import { HOTELS } from '../src/engine/world/hotel/index.ts';

const VIEWS = {
  close: { window: 0, aside: 0.5, over: 0.2, before: 2.4, spread: 0.75 },
  slanted: { window: 3, aside: -2.2, over: 0.5, before: 2, spread: 0.7 },
  below: { window: 8, aside: 1, over: -2.6, before: 4, spread: 0.7 },
  other: { window: 6, aside: -0.4, over: 0.4, before: 2.4, spread: 0.75 },
  some: { window: 2, aside: 3, over: 1, before: 11, spread: 0.9 },
  village: { window: 0, aside: 6, over: 0, before: 30, spread: 0.8 },
  far: { window: 0, aside: 12, over: -10, before: 60, spread: 0.8 },
};

const CORNER = { off: 0.75, high: 1.65, meets: 0.9, spread: 1.3 };
const fromCorner = ({ low, high }, flips) => {
  const at = (axis, isFar) => (isFar ? high[axis] - CORNER.off : low[axis] + CORNER.off);
  const eye = [at(0, !flips), low[1] + CORNER.high, at(2, flips)];
  return { eye, toward: [at(0, flips), low[1] + CORNER.meets, at(2, !flips)], spread: CORNER.spread };
};
const intoRoom = ({ at: [x, y, z] }) => ({ eye: [x - 3.4, y + 1, z + 0.9], toward: [x + 3, y + 0.2, z - 0.4], spread: 0.8 });
const outOf = ({ at: [x, y, z] }) => ({ eye: [x + 2.2, y + 0.7, z + 0.3], toward: [x - 4, y + 0.6, z - 0.6], spread: 1.1 });
const viewsOf = ({ cells, windows }) => ({
  outside: { eye: [-34, 5, 5], toward: [0, 6, 0], spread: 1.15 },
  below: { eye: [-26, -3, -30], toward: [-4, 5, -34], spread: 1 },
  along: { eye: [-30, 6, 24], toward: [-8, 8, 26], spread: 1.1 },
  whole: { eye: [-52, 6, -2], toward: [0, 6, -2], spread: 1.25 },
  gate: { eye: [-7, 1.8, 2.6], toward: [0.4, 1.7, 0], spread: 1.1 },
  'look-in': intoRoom(windows[1]),
  'look-out': outOf(windows[0]),
  ...Object.fromEntries(cells.flatMap((cell) => [[cell.name, fromCorner(cell, false)], [`${cell.name}+`, fromCorner(cell, true)]])),
});

const [folder, place = 'village', chosen, width = '960', height = '540'] = process.argv.slice(2);
const hotel = HOTELS.find(({ name }) => name === place);
if (!hotel && place !== 'village') throw new Error(`no place ${place}: name village or one of ${HOTELS.map(({ name }) => name).join()}`);
const views = hotel ? viewsOf(hotel) : VIEWS;
const names = chosen?.split(',') ?? Object.keys(views).filter((name) => !name.endsWith('+'));
const script = await bundled('preview/windows.ts');
const html = (await readFile('preview/windows.html', 'utf8')).replace('__BUNDLE__', () => script);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 300000 });
const page = await browser.newPage();
page.on('console', (message) => {
  console.log(message.text().slice(0, 900));
  if (/Invalid|error/i.test(message.text())) process.exitCode = 1;
});
page.on('pageerror', ({ message }) => { console.log(`FAIL: ${message}`); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${server.address().port}/?hotel=${place}`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 240000 });
if (await page.evaluate(() => document.body.dataset.state) === 'failed') process.exitCode = 1;
else {
  await mkdir(folder, { recursive: true });
  for (const name of names) {
    const asked = views[name.replaceAll('_', ' ')];
    if (!asked) throw new Error(`no view ${name} among ${Object.keys(views).join()}`);
    const picture = await page.evaluate((...shot) => window.windows.shoot(...shot), asked, Number(width), Number(height));
    await writeFile(`${folder}/${name}.png`, Buffer.from(picture.split(',')[1], 'base64'));
    console.log(name, `${process.uptime().toFixed(0)} s`);
  }
}
await browser.close();
server.closeAllConnections();
server.close();
