/** @central Fails when the being cannot walk from the land into the caves and out again, when a picture on the way is black, when he cannot walk the whole farthest hall of the white rooms, or when the menu does not lead to the mouth and the white rooms. With a folder as its argument it also keeps a picture of every moment. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, dot, normalize, scale } from '../src/engine/math/vec3.ts';

const [folder] = process.argv.slice(2);
const CAVES = 3000;
const SIZE = folder ? { width: 640, height: 360 } : { width: 160, height: 90 };
const EYES_ASIDE = 0.75;
const STEP_SECONDS = 0.4;
const MOST_STEPS = 28;
const HALL_STEPS = 90;
const DARKEST = 40;
const LOADING_MILLISECONDS = 900000;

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
  const { mouth, up, across, inward, radius, gallery, farHall } = await page.evaluate(() => window.ainaion.caves());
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
  const walk = async (name, stand, way, hasArrived) => {
    const face = scale(add(scale(inward, Math.cos(EYES_ASIDE)), scale(across, Math.sin(EYES_ASIDE))), way);
    await page.evaluate((shot) => {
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
    if (!hasArrived(height)) failures.add(`${name}: after ${step} steps the being is still ${height.toFixed(1)} m from the middle of the planet`);
  };
  const onLand = (x, y, z) => add(mouth, add(scale(across, x), add(scale(up, y), scale(inward, z))));
  await walk('in', onLand(0, 0, -2.5), 1, (height) => height > CAVES);
  const inside = add(scale(up, 3200), scale(inward, 2.5));
  await walk('out', inside, -1, (height) => height < CAVES);
  const inHall = (z) => scale(normalize(add(scale(up, radius), add(scale(across, gallery[0]), scale(inward, gallery[2] + z)))), radius + gallery[1]);
  const deepNow = async () => {
    const { position } = await page.evaluate(() => window.ainaion.state());
    return (dot(inward, position) / dot(up, position)) * radius - gallery[2];
  };
  const [doorstep, wall] = [farHall.from - 2, farHall.to - 1.5];
  await page.evaluate((shot) => {
    window.ainaion.perchAt(shot.stand, shot.face);
    window.ainaion.advance(0.5);
  }, { stand: inHall(doorstep), face: add(scale(inward, Math.cos(EYES_ASIDE)), scale(across, Math.sin(EYES_ASIDE))) });
  await page.keyboard.down('w');
  for (let step = 0; step < HALL_STEPS && (await deepNow()) < wall; step++) {
    await page.evaluate((seconds) => window.ainaion.advance(seconds), STEP_SECONDS);
    await picture(`hall${String(step).padStart(2, '0')}`);
  }
  await page.keyboard.up('w');
  const deep = await deepNow();
  if (deep < wall) failures.add(`the being comes only ${(deep - farHall.from).toFixed(1)} m into the farthest hall`);
  for (const [place, isThere] of [['gallery', (height) => height > CAVES], ['cave', (height) => height < CAVES]]) {
    await page.evaluate((name) => document.querySelector(`#menu [data-place="${name}"]`).click(), place);
    if (!isThere(await heightNow())) failures.add(`the menu does not lead to ${place}`);
  }
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
failures.forEach((failure) => console.log(`FAIL ${failure}`));
if (!failures.size) console.log('ok the being walks into the caves, out again and through the farthest hall, and the menu leads to both places');
process.exit(failures.size ? 1 : 0);
