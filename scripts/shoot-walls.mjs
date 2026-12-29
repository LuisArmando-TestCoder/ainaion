/** @central Photographs his hands at the walls of the caves: he walks from the middle of the way into the wall, once met squarely and once at a slant, and is seen from close beside him: npm run shot:walls -- <folder>. Add a place to WALLS to see another wall. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { add, cross, normalize, rotateAround, scale, sub, tangentPart } from '../src/engine/math/vec3.ts';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'dist/walls'] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const [WIDTH, HEIGHT, FRAMES] = [640, 480, 2];
const WALLS = [
  { name: 'fending', place: 0.95, veers: -0.7, seconds: 5.5 },
  { name: 'at-a-slant', place: 0.78, veers: 0.7, seconds: 5.5 },
];
const EYES = { left: { ahead: -0.5, aside: -1.1, up: 1.6 }, right: { ahead: -0.5, aside: 1.1, up: 1.6 } };
const CHEST = 1.2;

const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
await mkdir(folder, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });

try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => console.log(message));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion?.caves() !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  const { way: spots, across, up: above, inward, radius } = await page.evaluate(() => window.ainaion.caves());
  const way = spots.map(([x, y, z]) => scale(normalize(add(scale(above, radius), add(scale(across, x), scale(inward, z)))), radius + y));
  for (const { name, place, veers, seconds } of WALLS) {
    const from = Math.round(place * (way.length - 2));
    const up = normalize(way[from]);
    const facing = rotateAround(normalize(tangentPart(sub(way[from + 1], way[from]), up)), up, veers);
    await page.evaluate((stand, toward) => window.ainaion.perchAt(stand, toward), way[from], facing);
    await page.evaluate(() => window.ainaion.advance(0.5));
    await page.keyboard.down('w');
    await page.evaluate((time) => window.ainaion.advance(time), seconds);
    const { position, blocked } = await page.evaluate(() => window.ainaion.state());
    const right = cross(up, facing);
    for (const [view, { ahead, aside, up: high }] of Object.entries(EYES)) {
      const eye = add(position, add(scale(up, high), add(scale(facing, ahead), scale(right, aside))));
      const image = await page.evaluate(async (from, target, width, height, frames) => {
        window.ainaion.watchFrom(from, target);
        for (let frame = 0; frame < frames; frame++) await window.ainaion.capture(width, height);
        return window.ainaion.capture(width, height);
      }, eye, add(position, scale(up, CHEST)), WIDTH, HEIGHT, FRAMES);
      await writeFile(`${folder}/${name}-${view}.png`, Buffer.from(image.split(',')[1], 'base64'));
    }
    console.log(name, blocked ? 'at the wall' : 'still walking', `${process.uptime().toFixed(0)} s`);
    await page.keyboard.up('w');
    await page.evaluate(() => window.ainaion.watchFrom(null));
  }
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
