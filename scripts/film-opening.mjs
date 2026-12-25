/** @central Films how everything begins, from the white room to the moment the player is free, with a visitor's own mouse and keys: node scripts/film-opening.mjs <folder> <page> <WxH> <seconds between pictures> <still|film>. Fails when a step does not happen in time. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'opening', pagePath = 'dist/index.html', size = '640x360', every = '1.5'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const between = Number(every);
await mkdir(folder, { recursive: true });
const html = await readFile(pagePath);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.setViewport({ width: 1280, height: 720 });
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen=opening`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });

let seconds = 0;
const look = () => page.evaluate(() => ({ failure: document.body.dataset.state === 'failed' && document.getElementById('notice').textContent, asks: document.getElementById('invitation').dataset.asks, ...window.ainaion.state().meeting, isOver: window.ainaion.state().meeting === null, position: window.ainaion.state().position }));
const shoot = async (name) => {
  const image = await page.evaluate((w, h) => window.ainaion.capture(w, h), width, height);
  await writeFile(join(folder, `${seconds.toFixed(1).padStart(5, '0')}-${name}.png`), Buffer.from(image.split(',')[1], 'base64'));
};
const pass = async (passed) => {
  await page.evaluate((amount) => window.ainaion.advance(amount), passed);
  seconds += passed;
};
const until = async (name, isSo, most) => {
  const began = seconds;
  for (;;) {
    const seen = await look();
    if (seen.failure) throw new Error(seen.failure);
    await shoot(name);
    if (isSo(seen)) {
      console.log(`${name}: ${(seconds - began).toFixed(1)} s ${JSON.stringify(seen)}`);
      return;
    }
    if (seconds - began > most) throw new Error(`${name}: not within ${most} s. ${JSON.stringify(seen)}`);
    await pass(between);
  }
};

try {
  await until('asks', ({ asks }) => asks === 'look', 15);
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await page.mouse.move(560, 300, { steps: 4 });
  await page.mouse.up();
  await pass(0.7);
  await until('rises', ({ errand }) => errand === 'approach', 14);
  await until('approaches', ({ errand }) => errand === 'summon', 20);
  await until('opens', ({ errand }) => errand === 'host', 12);
  await until('invites', ({ asks }) => asks === 'enter', 12);
  await page.keyboard.down('KeyW');
  await until('enters', ({ isInRoom, asks }) => !isInRoom && asks === 'nothing', 12);
  await until('leaves the room', ({ holdsCamera }) => !holdsCamera, 4);
  await until('closes', ({ isOver }) => isOver, 5);
  await page.keyboard.up('KeyW');
  await pass(2);
  await shoot('is free');
} catch (error) {
  console.error(`[failed] ${error.message}`);
  process.exitCode = 1;
} finally {
  server.closeAllConnections();
  server.close();
  await browser.close();
  process.exit();
}
