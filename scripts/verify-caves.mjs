/** @central Fails when anything on the land still leads into the caves, when the being cannot walk into them through the pass under the stone roots and out again, when a picture on the way is black, when he cannot walk the whole farthest hall of the white rooms, or when the menu does not lead to that pass and to the white rooms. With a folder as its argument it also keeps a picture of every moment. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, dot, normalize, scale } from '../src/engine/math/vec3.ts';
import { planRoots } from '../src/engine/world/index.ts';

const [folder] = process.argv.slice(2);
const [CAVES, ROOTS] = [3000, 4000];
const SIZE = folder ? { width: 640, height: 360 } : { width: 160, height: 90 };
const EYES_ASIDE = 0.75;
const STEP_SECONDS = 0.4;
const MOST_STEPS = 28;
const BEFORE_PASS = 12;
const HALL_STEPS = 90;
const DARKEST = 40;
const LOADING_MILLISECONDS = 900000;

const server = createServer(async (_, response) => response.setHeader('content-type', 'text/html').end(await readFile('dist/index.html')));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const failures = new Set();
let aside = EYES_ASIDE;
try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => failures.add(`page error: ${message}`));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  if (folder) await mkdir(folder, { recursive: true });
  const { foot, up, across, inward, radius, gallery, farHall } = await page.evaluate(() => window.ainaion.caves());
  const heightNow = () => page.evaluate(() => Math.hypot(...window.ainaion.state().position));
  const whereNow = () => page.evaluate(({ across, inward }) => { const { position, blocked } = window.ainaion.state(); const along = (axis) => axis.reduce((sum, value, index) => sum + value * position[index], 0).toFixed(1); return `${along(across)} ${along(inward)} ${blocked}`; }, { across, inward });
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
  const intoCaves = { across, inward };
  const outOfCaves = { across: scale(across, -1), inward: scale(inward, -1) };
  const walk = async (name, stand, ahead, hasArrived, mayArrive = true) => {
    const face = add(scale(ahead.inward, Math.cos(aside)), scale(ahead.across, Math.sin(aside)));
    if (stand) await page.evaluate((shot) => {
      window.ainaion.watchFrom(null);
      window.ainaion.perchAt(shot.stand, shot.face);
      window.ainaion.advance(0.5);
    }, { stand, face });
    await page.keyboard.down('w');
    let step = 0;
    for (; step < MOST_STEPS && !hasArrived(await heightNow()); step++) {
      await page.evaluate((seconds) => window.ainaion.advance(seconds), STEP_SECONDS);
      await picture(`${name}${String(step).padStart(2, '0')}`);
      if (folder) console.log(name, step, await whereNow());
    }
    for (let after = 0; after < 3; after++, step++) {
      await page.evaluate((seconds) => window.ainaion.advance(seconds), STEP_SECONDS);
      await picture(`${name}${String(step).padStart(2, '0')}`);
    }
    await page.keyboard.up('w');
    const height = await heightNow();
    if (hasArrived(height) !== mayArrive) failures.add(`${name}: after ${step} steps the being is ${height.toFixed(1)} m from the middle of the planet`);
  };
  const choose = async (place) => {
    aside = 0;
    await page.evaluate((name) => {
      document.querySelector(`#menu [data-place="${name}"]`).click();
      window.ainaion.advance(0.5);
    }, place);
  };
  const isInCaves = (height) => height > CAVES && height < ROOTS;
  const onLand = (x, y, z) => add(foot, add(scale(across, x), add(scale(up, y), scale(inward, z))));
  await walk('cliff', onLand(0, 0, -2.5), intoCaves, (height) => height > CAVES, false);
  await choose('cave');
  await picture('cave');
  if (!isInCaves(await heightNow())) failures.add('the menu does not lead into the first cave');
  const roots = await page.evaluate(async () => {
    const { open, ...space } = window.ainaion.roots();
    await open();
    return space;
  });
  const [passX, passY, passZ] = planRoots().pass;
  const beforePass = scale(normalize(add(scale(roots.up, roots.radius), add(scale(roots.across, passX), scale(roots.inward, passZ - BEFORE_PASS)))), roots.radius + passY + 0.4);
  await walk('in', beforePass, roots, isInCaves);
  const inside = add(scale(up, 3200), scale(inward, 2.5));
  await walk('out', inside, outOfCaves, (height) => height > ROOTS);
  const inHall = (z) => scale(normalize(add(scale(up, radius), add(scale(across, gallery[0]), scale(inward, gallery[2] + z)))), radius + gallery[1]);
  const deepNow = async () => {
    const { position } = await page.evaluate(() => window.ainaion.state());
    return (dot(inward, position) / dot(up, position)) * radius - gallery[2];
  };
  const [doorstep, wall] = [farHall.from - 2, farHall.to - 1.5];
  await page.evaluate((shot) => {
    window.ainaion.perchAt(shot.stand, shot.face);
    window.ainaion.advance(0.5);
  }, { stand: inHall(doorstep), face: add(scale(inward, Math.cos(aside)), scale(across, Math.sin(aside))) });
  await page.keyboard.down('w');
  for (let step = 0; step < HALL_STEPS && (await deepNow()) < wall; step++) {
    await page.evaluate((seconds) => window.ainaion.advance(seconds), STEP_SECONDS);
    await picture(`hall${String(step).padStart(2, '0')}`);
  }
  await page.keyboard.up('w');
  const deep = await deepNow();
  if (deep < wall) failures.add(`the being comes only ${(deep - farHall.from).toFixed(1)} m into the farthest hall`);
  await choose('gallery');
  if (!isInCaves(await heightNow())) failures.add('the menu does not lead to the white rooms');
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
failures.forEach((failure) => console.log(`FAIL ${failure}`));
if (!failures.size) console.log('ok nothing on the land leads into the caves, the being walks in through the roots, out again and through the farthest hall, and the menu leads to both places');
process.exit(failures.size ? 1 : 0);
