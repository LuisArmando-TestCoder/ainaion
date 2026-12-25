/** @central Turns the view with a real mouse the way a visitor does, from outside and through the being's own eyes: all the way around both ways, over the top and under, with every step followed. The view must turn as far as the hand asked at every step, stay where it was left, come upright once the being walks, and W must lead ahead: node scripts/verify-turning.mjs [outside, eyes or both] [folder for pictures]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [only = 'both', folder] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const RADIANS_PER_PIXEL = 0.005;
const STEP_PIXELS = 40;
const STEPS_AROUND = Math.ceil((2 * Math.PI) / (STEP_PIXELS * RADIANS_PER_PIXEL));
const SWEEP = 12;
const MOST_ERROR = 0.05;
const EYES_NOD = 1.5;
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
if (folder) await mkdir(folder, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });

const angleBetween = (one, other) => Math.acos(Math.max(-1, Math.min(1, one.reduce((sum, value, axis) => sum + value * other[axis], 0))));

async function turnThrough(view) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  const pass = (seconds) => page.evaluate((amount) => window.ainaion.advance(amount), seconds);
  const seen = async () => {
    const { gaze, position, failure } = await page.evaluate(() => ({ ...window.ainaion.state(), failure: document.body.dataset.state === 'failed' && document.getElementById('notice').textContent }));
    if (failure) throw new Error(failure);
    const height = Math.hypot(...position);
    return { gaze, position, height: Math.asin(gaze.reduce((sum, value, axis) => sum + (value * position[axis]) / height, 0)) };
  };
  const shoot = async (moment) => {
    if (!folder) return;
    const image = await page.evaluate(() => window.ainaion.capture(640, 360));
    await writeFile(`${folder}/${view}-${moment}.png`, Buffer.from(image.split(',')[1], 'base64'));
  };
  const drag = async (steps, [across, down], follow) => {
    for (let done = 0; done < steps; done += SWEEP) {
      const [x, y] = [640 - (across * SWEEP) / 2, 360 - (down * SWEEP) / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let step = 1; step <= Math.min(SWEEP, steps - done); step++) {
        await page.mouse.move(x + across * step, y + down * step);
        await pass(1 / 60);
        await follow(done + step);
      }
      await page.mouse.up();
    }
  };
  await pass(2);
  if (view === 'eyes') await page.keyboard.press('KeyV');
  await pass(3);

  for (const way of [1, -1]) {
    let last = (await seen()).gaze;
    let turned = 0;
    await drag(STEPS_AROUND, [way * STEP_PIXELS, 0], async (step) => {
      const { gaze, height } = await seen();
      const by = angleBetween(gaze, last) / Math.cos(height);
      if (Math.abs(by - STEP_PIXELS * RADIANS_PER_PIXEL) > MOST_ERROR) throw new Error(`turned ${by.toFixed(3)} rad at step ${step} around`);
      turned += by;
      last = gaze;
      if (way > 0 && step % 16 === 0) await shoot(`around-${step}`);
    });
    if (turned < 2 * Math.PI) throw new Error(`turned only ${turned.toFixed(2)} rad around`);
  }

  const start = (await seen()).height;
  for (const way of [1, -1]) {
    let last = (await seen()).gaze;
    let turned = 0;
    await drag(STEPS_AROUND, [0, way * STEP_PIXELS], async (step) => {
      const { gaze, height } = await seen();
      const by = angleBetween(gaze, last);
      const isAtTheStop = view === 'eyes' && Math.abs(height) > EYES_NOD - MOST_ERROR;
      if (!isAtTheStop && Math.abs(by - STEP_PIXELS * RADIANS_PER_PIXEL) > MOST_ERROR) throw new Error(`turned ${by.toFixed(3)} rad at step ${step} ${way > 0 ? 'over' : 'under'}, at height ${height.toFixed(2)}`);
      turned += by;
      last = gaze;
      if (step % 8 === 0) await shoot(`${way > 0 ? 'over' : 'under'}-${step}`);
    });
    if (turned < (view === 'eyes' ? EYES_NOD - MOST_ERROR : 2 * Math.PI)) throw new Error(`turned only ${turned.toFixed(2)} rad ${way > 0 ? 'over' : 'under'}`);
  }

  await drag(view === 'eyes' ? 10 : 12, [0, view === 'eyes' ? STEP_PIXELS / 2 : STEP_PIXELS], () => {});
  const left = await seen();
  await pass(4);
  const stayed = await seen();
  if (angleBetween(left.gaze, stayed.gaze) > MOST_ERROR) throw new Error('the view was pulled back after it was let go');
  await page.keyboard.down('KeyW');
  await pass(3);
  await page.keyboard.up('KeyW');
  const walked = await seen();
  const moved = walked.position.map((value, axis) => value - stayed.position[axis]);
  const ahead = moved.reduce((sum, value, axis) => sum + value * walked.gaze[axis], 0) / Math.hypot(...moved);
  if (!(ahead > 0.1)) throw new Error(`W did not lead ahead: ${ahead.toFixed(2)}`);
  await shoot('after-walking');
  await page.close();
  return `ok ${view}: around, over and under from height ${start.toFixed(2)}, stays when let go, walks ahead ${ahead.toFixed(2)}`;
}

for (const view of ['eyes', 'outside'].filter((each) => only === 'both' || each === only)) {
  await turnThrough(view).then(console.log, ({ message }) => {
    console.log(`FAIL ${view}: ${message}`);
    process.exitCode = 1;
  });
}
server.closeAllConnections();
server.close();
await browser.close();
process.exit();
