/** @central Photographs the being in both of its bodies at the same moments, standing, walking, running, with the staff on the back, in the hand and in flight, each body chosen by its entry in the menu: node scripts/shoot-bodies.mjs <folder> [place of the menu]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'dist/bodies', place = 'snow'] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const [WIDTH, HEIGHT, FRAMES] = [960, 540, 2];
const BODIES = ['female', 'male'];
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
  const choose = (entry) => page.evaluate((selector) => document.querySelector(`#menu ${selector}`).click(), entry);
  const shoot = async (moment) => {
    for (const body of BODIES) {
      await choose(`[data-body="${body}"]`);
      await pass(1 / 60);
      const image = await page.evaluate(async (width, height, frames) => {
        for (let frame = 0; frame < frames; frame++) await window.ainaion.capture(width, height);
        return window.ainaion.capture(width, height);
      }, WIDTH, HEIGHT, FRAMES);
      await writeFile(`${folder}/${moment}-${body}.png`, Buffer.from(image.split(',')[1], 'base64'));
    }
    console.log(moment, `${process.uptime().toFixed(0)} s`);
  };
  const view = (zoom, orbit, pitch = 0) => page.evaluate((...look) => window.ainaion.setView(...look), zoom, orbit, pitch);
  await choose('[data-hour="noon"]:not([data-place])');
  await choose(`[data-place="${place}"]`);
  await view(0.6, 2.6);
  await pass(3);
  await shoot('standing');
  await page.keyboard.down('KeyW');
  await view(0.6, 1.5);
  await pass(1.5);
  await shoot('walking');
  await page.keyboard.down('ShiftLeft');
  await pass(1.7);
  await shoot('running');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  await choose('[data-place="glider"]');
  await pass(1);
  await page.keyboard.press('KeyG');
  await pass(5);
  await view(0.6, 2.4);
  await shoot('staff-in-hand');
  await page.keyboard.press('KeyJ');
  await pass(3);
  await view(0.6, 0.5);
  await shoot('staff-on-back');
  await page.keyboard.press('KeyG');
  await pass(4);
  await page.keyboard.down('KeyW');
  await pass(4);
  await view(0.9, 0.9);
  await shoot('flying');
  console.log(JSON.stringify(await page.evaluate(() => window.ainaion.state().glider)));
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
