/** @central Photographs the places that carry the refrain, each from where one reads it: npm run shot:refrain -- [folder] [names, a kind and which one, such as ruin0,ruin3:1,cave:2,gallery:0,room]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { add, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { fromSanctuary, planCave, planGallery, refrainInCaves, refrainInGallery, refrainInRooms, refrainOnRuin, sanctuariesOf, shapeCave, shapeRoots, WORLD_SEED, writeInGallery, writeInHallway, writeInRoom, writeOnDome, writeStory, writeUpTower } from '../src/engine/world/index.ts';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'dist/refrain', chosen = 'ruin0,ruin2:1,cave:0,cave:1,gallery:0,room'] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const RISING_SECONDS = 20;
const BEHIND = 1.5;
const FRAMES = 6;
const SIZE = { width: 800, height: 450 };

const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
await mkdir(folder, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });

const NOWHERE = [0, 0, 0];
const EYE = 1.6;

const readerOf = ({ centre, readFrom }, worldOf, back) => {
  const way = sub(readFrom, centre);
  const before = add(centre, scale(way, Math.min(1, back / Math.hypot(...way))));
  return { target: worldOf(centre), eye: worldOf(before), feet: worldOf(add(add(before, scale(normalize([way[0], 0, way[2]]), BEHIND)), [0, -EYE, 0])) };
};

try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => console.log(message));
  page.on('console', (message) => message.type() === 'error' && console.log(message.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion?.caves() !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  console.log('open', process.uptime().toFixed(0));
  const caves = await page.evaluate(() => window.ainaion.caves());
  const roots = chosen.includes('room') ? await page.evaluate(async () => {
    const found = window.ainaion.roots();
    await found.open();
    return { ...found, open: 0 };
  }) : undefined;
  const within = (frame) => ([x, y, z]) => scale(normalize(add(scale(frame.up, frame.radius), add(scale(frame.across, x), scale(frame.inward, z)))), frame.radius + y);
  const inCave = within(caves);
  const shape = shapeCave(planCave());
  const ruins = sanctuariesOf(WORLD_SEED);
  const caveSigns = [writeUpTower, writeInHallway, writeOnDome, writeStory].flatMap((write) => write(shape));
  const gallery = planGallery();
  const inGallery = (spot) => inCave(add(spot, shape.plan.gallery));
  const kinds = {
    cave: () => ({ written: refrainInCaves(shape, caveSigns), worldOf: inCave, back: 4.5 }),
    gallery: () => ({ written: refrainInGallery(gallery, writeInGallery(gallery, NOWHERE)), worldOf: inGallery, back: 2.4 }),
    room: () => {
      const rooms = shapeRoots();
      return { written: refrainInRooms(rooms, rooms.plan.rooms.flatMap(writeInRoom)), worldOf: within(roots), back: 3 };
    },
  };
  const onRuin = (ruin) => ({ written: refrainOnRuin(ruin.plan), worldOf: (local) => fromSanctuary(ruin, local), back: 5 });
  for (const name of chosen.split(',')) {
    const isRuin = name.startsWith('ruin');
    const [kind, which = '0'] = name.split(':');
    const { written, worldOf, back } = isRuin ? onRuin(ruins[Number(kind.slice(4))]) : kinds[kind]();
    const { target, eye, feet } = readerOf(written[Number(which)], worldOf, back);
    await page.evaluate((stand, toward) => window.ainaion.perchAt(stand, toward), feet, normalize(sub(target, eye)));
    await page.evaluate((seconds) => window.ainaion.advance(seconds), isRuin ? RISING_SECONDS : 0.5);
    const image = await page.evaluate(async (from, to, { width, height }, frames) => {
      window.ainaion.watchFrom(from, to);
      for (let frame = 0; frame < frames; frame++) await window.ainaion.capture(width, height);
      const taken = await window.ainaion.capture(width, height);
      window.ainaion.watchFrom(null);
      return taken;
    }, eye, target, SIZE, FRAMES);
    await writeFile(`${folder}/${name.replace(':', '-')}.png`, Buffer.from(image.split(',')[1], 'base64'));
    console.log(name, process.uptime().toFixed(0));
  }
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
