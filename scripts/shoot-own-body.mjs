/** @central Photographs the being fading from its own sight: outside, the way in, ahead, down at the feet and back, then the way out: node scripts/shoot-own-body.mjs <folder> [place of the menu]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'dist/own-body', place = 'grass'] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const [WIDTH, HEIGHT, FRAMES] = [480, 270, 3];
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
await mkdir(folder, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });

try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => console.log(message));
  page.on('console', (line) => line.type() === 'error' && console.log(line.text()));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  const pass = (seconds) => page.evaluate((amount) => window.ainaion.advance(amount), seconds);
  const shoot = async (moment) => {
    const image = await page.evaluate(async (width, height, frames) => {
      for (let frame = 0; frame < frames; frame++) await window.ainaion.capture(width, height);
      return window.ainaion.capture(width, height);
    }, WIDTH, HEIGHT, FRAMES);
    await writeFile(`${folder}/${moment}.png`, Buffer.from(image.split(',')[1], 'base64'));
    console.log(moment, `${process.uptime().toFixed(0)} s`);
  };
  const drag = async (across, down) => {
    await page.mouse.move(640, 360);
    await page.mouse.down();
    await page.mouse.move(640 + across, 360 + down);
    await pass(1 / 60);
    await page.mouse.up();
  };
  await page.evaluate((name) => document.querySelector(`#menu [data-place="${name}"]`).click(), place);
  await pass(3);
  await shoot('outside');
  await page.keyboard.press('KeyV');
  for (const step of [1, 2, 3, 4, 5, 6]) {
    await pass(0.1);
    await shoot(`in-${step}`);
  }
  await pass(1);
  await shoot('ahead');
  await drag(0, 180);
  await shoot('down');
  await drag(0, 180);
  await shoot('feet');
  await page.keyboard.press('KeyV');
  await pass(2);
  await shoot('outside-again');
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
