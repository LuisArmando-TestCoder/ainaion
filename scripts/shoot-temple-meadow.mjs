/** @central Photographs the flowering floors of the temple, at set hours of its own clock and from set places in hall space: node scripts/shoot-temple-meadow.mjs <folder> [views] [width] [height] [plain]. A graphics card made of software needs `plain`, which leaves out the paint of the temple itself. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { normalize, sub } from '../src/engine/math/vec3.ts';
import { buildPlanet, DAY_SECONDS, fromShrine, localClock, templeOn } from '../src/engine/world/index.ts';
import { browserArgs, browserPath } from './browser-path.mjs';
import { paintTemplePlainly } from './plain-temple.mjs';

const VIEWS = {
  hall: { hour: 15.6, being: [8, 0, 6], eye: [7.6, 1.7, 0.4], target: [-2, 0.9, 0] },
  low: { hour: 16.2, being: [2, 0, 7], eye: [1.6, 0.9, 6.3], target: [-7, 1.6, -3] },
  altar: { hour: 15.2, being: [-4.5, 0, 6], eye: [-5.2, 2.4, 3.2], target: [3, 0.6, -1] },
  morning: { hour: 9, being: [-4.5, 0, 6], eye: [7.6, 2.1, 5], target: [-3, 0.5, -3] },
  gallery: { hour: 15.6, being: [8.2, 5, 3], eye: [8.6, 6.7, 5.6], target: [6.8, 5.2, -5] },
  door: { hour: 14.98, being: [24, -2.5, 6], eye: [21, 1.6, 4.2], target: [9, 0.6, -0.6] },
  court: { hour: 14.5, being: [24, -2.5, -7], eye: [19.4, 1.4, -13], target: [30, -1.6, -13] },
  night: { hour: 23, being: [8, 0, 6], eye: [7.6, 1.7, 0.4], target: [-2, 0.9, 0] },
};
const LOADING_MILLISECONDS = 900000;
const SETTLES = 3;
const SETTLING_FRAMES = 12;

const [folder = 'shots', chosen = Object.keys(VIEWS).join(','), width = '960', height = '540', paint = ''] = process.argv.slice(2);
const { shrine } = templeOn(buildPlanet(7));
const placeOf = (spot) => fromShrine(shrine, spot);
const secondsUntil = (hour, now) => ((hour - localClock(shrine.up, now).hour + 24) % 24) * (DAY_SECONDS / 24);

const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
try {
  await mkdir(folder, { recursive: true });
  const page = await browser.newPage();
  if (paint === 'plain') await page.evaluateOnNewDocument(paintTemplePlainly);
  page.on('console', (message) => message.type() === 'error' && console.log(`[console] ${message.text().slice(0, 1200)}`));
  page.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
  if (failure) throw new Error(failure);
  for (const name of chosen.split(',')) {
    const { hour, being, eye, target } = VIEWS[name];
    const now = await page.evaluate(() => window.ainaion.state().seconds);
    const image = await page.evaluate(async ({ wait, at, facing, from, toward, size, settles, frames }) => {
      const world = window.ainaion;
      world.skip(wait);
      world.perchAt(at, facing);
      world.watchFrom(from, toward);
      for (let frame = 0; frame < frames; frame++) {
        world.advance(settles / frames);
        await world.capture(size[0] / 4, size[1] / 4);
      }
      await world.capture(...size);
      return world.capture(...size);
    }, { wait: secondsUntil(hour, now + SETTLES), at: placeOf(being), facing: normalize(sub(placeOf(target), placeOf(being))), from: placeOf(eye), toward: placeOf(target), size: [Number(width), Number(height)], settles: SETTLES, frames: SETTLING_FRAMES });
    await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
    console.log(name, `${folder}/${name}.png`);
  }
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
