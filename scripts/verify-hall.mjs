/** @central Plays the farthest white hall with a visitor's own keys: whoever waits comes into view, the Wendigo rises before it, opens its door and leaves, the being follows it to the tree in the great temple, the door closes, the Wendigo leaves the resting being its view, and the little white giant has come along. Fails when a step does not happen in time: node scripts/verify-hall.mjs [folder for pictures] [--hurried]. Hurried, the being walks at the door as soon as it begins to open, and must get through in one go, ahead of the Wendigo. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const isHurried = process.argv.includes('--hurried');
const [folder] = process.argv.slice(2).filter((word) => word !== '--hurried');
const LOADING_MILLISECONDS = 900000;
const CAVES = 3000;
const STARTS_BEFORE = 22;
const BETWEEN = 1;
const COMES_WITHIN = 15;
const KEEPS_AWAY = 2.5;
const RESTS = 25;
const COMES_NEARER = 4;
const EYES_ASIDE = 0.75;
const SIZE = { width: 320, height: 180 };
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
if (folder) await mkdir(folder, { recursive: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  await page.evaluate(({ before, aside }) => {
    const { hall, inward, across } = window.ainaion.caves();
    const facing = inward.map((value, axis) => Math.cos(aside) * value + Math.sin(aside) * across[axis]);
    window.ainaion.perchAt(hall.map((value, axis) => value - before * inward[axis]), facing);
    window.ainaion.advance(0.5);
  }, { before: STARTS_BEFORE, aside: EYES_ASIDE });
  let seconds = 0;
  const until = async (name, isSo, most) => {
    for (const began = seconds; ; seconds += BETWEEN) {
      const seen = await page.evaluate(() => ({ ...window.ainaion.state().monster, little: window.ainaion.state().littleGiant, height: Math.hypot(...window.ainaion.state().position), failure: document.body.dataset.state === 'failed' && document.getElementById('notice').textContent }));
      if (seen.failure) throw new Error(seen.failure);
      if (folder) {
        const image = await page.evaluate(({ width, height }) => window.ainaion.capture(width, height), SIZE);
        await writeFile(`${folder}/${String(seconds).padStart(3, '0')}-${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
      }
      if (isSo(seen)) return console.log(`ok ${name} after ${seconds - began} s, ${JSON.stringify(seen)}`);
      if (seconds - began > most) throw new Error(`${name}: not within ${most} s, ${JSON.stringify(seen)}`);
      await page.evaluate((amount) => window.ainaion.advance(amount), BETWEEN);
    }
  };
  await page.keyboard.down('KeyW');
  await until('sees', ({ errand, metres }) => errand === 'rise' && metres < 12, 10);
  if (isHurried) await page.evaluate((amount) => window.ainaion.advance(amount), COMES_NEARER);
  await page.keyboard.up('KeyW');
  await until('rises', ({ errand }) => errand === 'summon', 14);
  if (isHurried) {
    await until('begins-to-open', ({ openness }) => openness > 0, 12);
    await page.keyboard.down('KeyW');
    await until('crosses-in-one-go', ({ height, errand }) => height < CAVES && (errand === 'summon' || errand === 'enter'), 6);
  } else {
    await until('opens', ({ errand }) => errand === 'enter', 12);
    await until('goes-first', ({ errand }) => errand === 'close', 40);
    await page.keyboard.down('KeyW');
    await until('follows', ({ height }) => height < CAVES, 14);
  }
  await until('arrives', () => seconds % 2 === 0, 2);
  await page.keyboard.up('KeyW');
  await until('closes', ({ errand, openness }) => errand === 'roam' && openness === 0, isHurried ? 45 : 14);
  await until('leaves-room', ({ metres }) => metres > KEEPS_AWAY, 2);
  const rested = seconds + RESTS;
  await until('lets-him-look', ({ openness }) => {
    if (openness > 0) throw new Error('a door opened beside the resting being');
    return seconds >= rested;
  }, RESTS + BETWEEN);
  await until('comes-along', ({ little, height }) => little.isFriend && little.at !== null && Math.abs(Math.hypot(...little.at) - height) < COMES_WITHIN, 20);
} catch (error) {
  console.error(`FAIL ${error.message}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
