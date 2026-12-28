/** @central Pictures of a village in the wall of the rift on its small stage, preview/windows.ts. `node scripts/shoot-windows.mjs <folder> <views> [width] [height]`, where a view is a name of VIEWS below; those with an eye of their own stand in the hotel and are shot apart from the windows. Fails when a shader is refused. */
import puppeteer from 'puppeteer-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { browserArgs, browserPath } from './browser-path.mjs';
import { bundled } from './bundling.mjs';

const VIEWS = {
  close: { window: 0, aside: 0.5, over: 0.2, before: 2.4, spread: 0.75 },
  slanted: { window: 3, aside: -2.2, over: 0.5, before: 2, spread: 0.7 },
  below: { window: 8, aside: 1, over: -2.6, before: 4, spread: 0.7 },
  other: { window: 6, aside: -0.4, over: 0.4, before: 2.4, spread: 0.75 },
  some: { window: 2, aside: 3, over: 1, before: 11, spread: 0.9 },
  village: { window: 0, aside: 6, over: 0, before: 30, spread: 0.8 },
  front: { eye: [-26, 5, 3], toward: [0, 6.5, 0], spread: 0.95 },
  terrace: { eye: [-6, 1.7, 5.6], toward: [0, 2.4, 0], spread: 1.1 },
  hall: { eye: [0.9, 1.7, 0.6], toward: [6, 1.9, -0.6], spread: 1.25 },
  fireside: { eye: [4.6, 1.6, 1.4], toward: [1.6, 1.3, -4], spread: 1.1 },
  desk: { eye: [1.6, 1.6, 0.6], toward: [5, 1.3, 3.1], spread: 1.05 },
  floor: { eye: [2.6, 1.1, 0.4], toward: [4.4, 0, 0.8], spread: 0.8 },
  dining: { eye: [0.9, 1.7, -5.2], toward: [6, 0.9, -8.6], spread: 1.15 },
  library: { eye: [1, 1.7, 5.2], toward: [6, 1.2, 9.2], spread: 1.15 },
  stairs: { eye: [7.8, 1.7, -0.4], toward: [12, 2.6, 0.9], spread: 1.25 },
  corridor: { eye: [6.3, 8.4, -10], toward: [6.3, 8, 0], spread: 1.1 },
  room: { eye: [4.7, 8.45, 5.1], toward: [1.2, 7.6, 5.7], spread: 1.25 },
  boards: { eye: [2.6, 7.9, 5.3], toward: [3.2, 6.8, 6.2], spread: 0.7 },
  bed: { eye: [0.9, 8.4, 4.1], toward: [4.4, 7.4, 6.6], spread: 1.2 },
  outlook: { eye: [2.6, 8.4, 5.6], toward: [0, 8.35, 5.6], spread: 0.9 },
  far: { window: 0, aside: 12, over: -10, before: 60, spread: 0.8 },
};

const [folder, chosen = Object.keys(VIEWS).filter((name) => !('toward' in VIEWS[name])).join(), width = '960', height = '540'] = process.argv.slice(2);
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
const isHotel = chosen.split(',').every((name) => 'toward' in VIEWS[name]);
await page.goto(`http://127.0.0.1:${server.address().port}/${isHotel ? '?wall=hotel' : ''}`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 240000 });
if (await page.evaluate(() => document.body.dataset.state) === 'failed') process.exitCode = 1;
else {
  await mkdir(folder, { recursive: true });
  for (const name of chosen.split(',')) {
    const picture = await page.evaluate((...asked) => window.windows.shoot(...asked), VIEWS[name], Number(width), Number(height));
    await writeFile(`${folder}/${name}.png`, Buffer.from(picture.split(',')[1], 'base64'));
    console.log(name, `${process.uptime().toFixed(0)} s`);
  }
}
await browser.close();
server.closeAllConnections();
server.close();
