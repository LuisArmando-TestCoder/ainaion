/** @central Fails when the being cannot walk through the rift into the land of stone roots and out again, or from the end of the deep hall into the caves and back to that same hall, or when a picture on the way is black. With a folder as argument it leaves the pictures there. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, dot, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { planRoots, RIFT, WORMHOLE } from '../src/engine/world/index.ts';

const [folder] = process.argv.slice(2);
const SIZE = folder ? { width: 640, height: 360 } : { width: 160, height: 90 };
const EYES_ASIDE = 0.75;
const STEP_SECONDS = 0.4;
const MOST_STEPS = 24;
const DARKEST = 40;
const BEFORE_BALL = WORMHOLE.radius + 3;
const LOADING_MILLISECONDS = 300000;
const PLACES = { land: [0, 1000], caves: [2800, 3700], roots: [4000, 5000] };

const server = createServer(async (_, response) => response.setHeader('content-type', 'text/html').end(await readFile('dist/index.html')));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const failures = new Set();
try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => failures.add(`page error: ${message}`));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  if (folder) await mkdir(folder, { recursive: true });
  const { foot, up, across, inward, radius } = await page.evaluate(async () => {
    const roots = window.ainaion.roots();
    await roots.open();
    return { foot: roots.foot, up: roots.up, across: roots.across, inward: roots.inward, radius: roots.radius };
  });
  const isIn = (place, height) => height > PLACES[place][0] && height < PLACES[place][1];
  const heightNow = () => page.evaluate(() => Math.hypot(...window.ainaion.state().position));
  const besideRift = async () => {
    const { position, blocked } = await page.evaluate(() => window.ainaion.state());
    const apart = sub(position, foot);
    return `${[across, up, inward].map((axis) => dot(axis, apart).toFixed(2)).join(', ')} from the rift, ${blocked ? 'blocked' : 'free'}`;
  };
  const picture = async (name) => {
    const { image, brightest } = await page.evaluate(async ({ width, height }) => {
      const taken = await window.ainaion.capture(width, height);
      const shown = new Image();
      shown.src = taken;
      await shown.decode();
      const canvas = new OffscreenCanvas(width, height).getContext('2d');
      canvas.drawImage(shown, 0, 0);
      return { image: taken, brightest: canvas.getImageData(0, 0, width, height).data.reduce((most, value, index) => (index % 4 === 3 ? most : Math.max(most, value)), 0) };
    }, SIZE);
    if (brightest < DARKEST) failures.add(`${name} is black: its brightest point is ${brightest} of 255`);
    if (folder) await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  };
  const advance = (seconds) => page.evaluate((passed) => window.ainaion.advance(passed), seconds);
  const stand = async (at, way, { across: side, inward: ahead } = { across, inward }) => {
    const face = scale(add(scale(ahead, Math.cos(EYES_ASIDE)), scale(side, Math.sin(EYES_ASIDE))), way);
    await page.evaluate((shot) => {
      window.ainaion.watchFrom(null);
      window.ainaion.perchAt(shot.at, shot.face);
      window.ainaion.advance(0.5);
    }, { at, face });
  };
  const walkInto = async (name, place, key = 'w') => {
    await page.keyboard.down(key);
    let step = 0;
    for (; step < MOST_STEPS && !isIn(place, await heightNow()); step++) {
      await advance(STEP_SECONDS);
      await picture(`${name}${String(step).padStart(2, '0')}`);
    }
    for (let after = 0; after < 3; after++, step++) {
      await advance(STEP_SECONDS);
      await picture(`${name}${String(step).padStart(2, '0')}`);
    }
    await page.keyboard.up(key);
    const height = await heightNow();
    console.log(`${name}: ${isIn(place, height) ? 'arrives in' : 'does not reach'} the ${place} after ${step} steps`);
    if (!isIn(place, height)) failures.add(`${name}: after ${step} steps the being is still ${height.toFixed(1)} m from the middle of the planet (${await besideRift()})`);
  };
  const onLand = (x, y, z) => add(foot, add(scale(across, x), add(scale(up, y), scale(inward, z))));
  const inRoots = ([x, y, z]) => scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
  await stand(onLand(0, 0.2, RIFT.ball.onLand - BEFORE_BALL), 1);
  await walkInto('in', 'roots');
  await stand(inRoots([0, RIFT.sunk + 0.3, RIFT.ball.inRoots + BEFORE_BALL]), -1);
  await walkInto('out', 'land');
  const [x, y, z] = planRoots().pass;
  await stand(inRoots([x, y + 0.4, z - 5]), 1);
  await walkInto('pass', 'caves');
  const caves = await page.evaluate(() => window.ainaion.caves());
  await stand(add(scale(caves.up, caves.radius), scale(caves.inward, 2.5)), -1, caves);
  await walkInto('back', 'roots');
  const lost = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
  if (lost) failures.add(lost);
} catch (error) {
  failures.add(error.message);
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
failures.forEach((failure) => console.error(`FAIL ${failure}`));
if (failures.size === 0) console.log('the rift and the pass can be walked both ways');
process.exit(failures.size === 0 ? 0 : 1);
