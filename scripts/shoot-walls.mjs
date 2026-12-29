/** @central Photographs his hands at walls: he walks from the middle of the way into the wall and fends it off, and along the wall of the great temple and strokes it, and is seen from close beside him: npm run shot:walls -- <folder>. Add a place to WALLS to see another wall. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { add, cross, normalize, rotateAround, scale, sub, tangentPart } from '../src/engine/math/vec3.ts';
import { buildPlanet, fromShrine, SHRINE, templeOn, WORLD_SEED } from '../src/engine/world/index.ts';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'dist/walls'] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const [WIDTH, HEIGHT, FRAMES] = [640, 480, 2];
const WALLS = [
  { name: 'fending', stand: (way) => inTheCave(way, 0.95, -0.7), seconds: 5.5 },
  { name: 'stroking', stand: () => besideTheTempleWall(), seconds: 2 },
];
const EYES = { left: { ahead: -0.5, aside: -1.1, up: 1.6 }, right: { ahead: -0.5, aside: 1.1, up: 1.6 }, behind: { ahead: -1.4, aside: 0, up: 1.7 } };
const CHEST = 1.2;

function inTheCave(way, place, veers) {
  const from = Math.round(place * (way.length - 2));
  const up = normalize(way[from]);
  return { at: way[from], facing: rotateAround(normalize(tangentPart(sub(way[from + 1], way[from]), up)), up, veers) };
}

function besideTheTempleWall() {
  const { shrine } = templeOn(buildPlanet(WORLD_SEED));
  const aside = SHRINE.hall.side - 0.5;
  const at = fromShrine(shrine, [-7, 0, aside]);
  return { at, facing: normalize(tangentPart(sub(fromShrine(shrine, [0, 0, aside]), at), normalize(at))) };
}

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
  for (const { name, stand, seconds } of WALLS) {
    const { at, facing } = stand(way);
    const up = normalize(at);
    await page.evaluate((place, toward) => window.ainaion.perchAt(place, toward), at, facing);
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
