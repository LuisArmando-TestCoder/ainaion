/** @central Photographs the being coming down from a height in the running world, once for each fall in FALLS, and names every picture after the landing the engine chose: node scripts/shoot-landings.mjs <folder> [place of the menu]. Build first. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'dist/landings', place = 'snow'] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const [WIDTH, HEIGHT, FRAMES, STEP] = [800, 450, 2, 1 / 60];
const LONGEST_FALL = 600;
const AFTER_TOUCHING = { early: 0.05, held: 0.45 };
const FALLS = [
  { from: 45, keys: [] },
  { from: 45, keys: [] },
  { from: 45, keys: [] },
  { from: 45, keys: [] },
  { from: 3.4, keys: [] },
  { from: 3.4, keys: [] },
  { from: 3.4, keys: ['KeyW', 'ShiftLeft'], at: { early: 0.12, held: 0.2 } },
];
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
await mkdir(folder, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });

try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => console.log(message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  const pass = (seconds) => page.evaluate((amount) => window.ainaion.advance(amount), seconds);
  const choose = (entry) => page.evaluate((selector) => document.querySelector(`#menu ${selector}`).click(), entry);
  const shoot = async (name) => {
    const image = await page.evaluate(async (width, height, frames) => {
      for (let frame = 0; frame < frames; frame++) await window.ainaion.capture(width, height);
      return window.ainaion.capture(width, height);
    }, WIDTH, HEIGHT, FRAMES);
    await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
    console.log(name, `${process.uptime().toFixed(0)} s`);
  };
  const untilTouching = () => page.evaluate((step, longest) => {
    for (let frame = 0; frame < longest; frame++) {
      window.ainaion.advance(step);
      const { landing } = window.ainaion.state();
      if (landing && landing.stage !== 'reaching') return landing;
    }
    return null;
  }, STEP, LONGEST_FALL);
  await choose('[data-hour="noon"]:not([data-place])');
  await choose(`[data-place="${place}"]`);
  await pass(3);
  for (const { from, keys, at = AFTER_TOUCHING } of FALLS) {
    await page.evaluate(() => window.ainaion.setView(0.6, 2.2, 0.15));
    for (const key of keys) await page.keyboard.down(key);
    await pass(keys.length > 0 ? 1.5 : 0.5);
    await page.evaluate((metres) => window.ainaion.liftBy(metres), from);
    const landing = await untilTouching();
    if (landing === null) throw new Error(`The fall from ${from} m never became a landing`);
    let spent = 0;
    for (const [moment, seconds] of Object.entries(at)) {
      await pass(seconds - spent);
      spent = seconds;
      await shoot(`${landing.kind}-${moment}`);
    }
    for (const key of keys) await page.keyboard.up(key);
    await pass(4);
  }
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
