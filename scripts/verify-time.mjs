/** @central Drags the hour the way a visitor does, with a real mouse on the real page: he walks a while, the hour is pressed and pulled back, and everything must go back over the way it came, stand still when the hand does, and go on forwards when it is let go: A tap opens the menu instead: node scripts/verify-time.mjs [folder for pictures]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const STEP = 1 / 60;
const WALKED_SECONDS = 3;
const PULLS = 90;
const PIXELS_A_PULL = 4;
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
if (folder) await mkdir(folder, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`page error: ${error.message}`));
await page.setViewport({ width: 480, height: 270 });
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });

const pass = (seconds) => page.evaluate((amount) => window.ainaion.advance(amount), seconds);
const show = async () => {
  await page.evaluate((seconds) => window.ainaion.showFrame(seconds), STEP);
  const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
  if (failure) throw new Error(failure);
};
const now = async () => {
  const state = await page.evaluate(() => ({ ...window.ainaion.state(), hour: document.querySelector('#hour [data-now]').textContent, failure: document.body.dataset.state === 'failed' && document.getElementById('notice').textContent }));
  if (state.failure) throw new Error(state.failure);
  return state;
};
const apart = (one, other) => Math.hypot(...one.position.map((value, axis) => value - other.position[axis]));
const shoot = async (moment) => {
  if (!folder) return;
  const image = await page.evaluate(() => window.ainaion.capture(640, 360));
  await writeFile(`${folder}/${moment}.png`, Buffer.from(image.split(',')[1], 'base64'));
};
const check = (isRight, words) => {
  if (!isRight) throw new Error(words);
  console.log(`ok: ${words}`);
};

await pass(1);
const start = await now();
await page.keyboard.down('KeyW');
await pass(WALKED_SECONDS);
await page.keyboard.up('KeyW');
const walked = await now();
check(apart(walked, start) > 1, `he walked ${apart(walked, start).toFixed(1)} m`);
await show();
await shoot('walked');

const box = await (await page.$('#hour')).boundingBox();
const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
const menuNow = () => page.evaluate(() => document.body.dataset.menu);
await page.mouse.click(x, y);
check((await menuNow()) === 'open', 'a tap on the hour opens the menu');
await page.click('#sky');
check((await menuNow()) === 'closed', 'a tap on the clock closes it');
await page.mouse.move(x, y);
await page.mouse.down();
for (let pull = 1; pull <= PULLS; pull++) {
  await page.mouse.move(x - pull * PIXELS_A_PULL, y);
  await show();
  await pass(STEP * 2);
}
const back = await now();
check(back.seconds < walked.seconds - 1, `life went back ${(walked.seconds - back.seconds).toFixed(2)} s`);
check(apart(back, start) < apart(walked, start) - 0.5, `he is ${apart(back, start).toFixed(1)} m from where he set out`);
check(back.hour !== walked.hour, `the hour went from ${walked.hour} to ${back.hour}`);
await shoot('back');

await page.mouse.up();
check((await menuNow()) === 'closed', 'a drag leaves the menu closed');
await show();
await pass(1);
const after = await now();
check(after.seconds > back.seconds, 'life goes on when the hour is let go');
await show();
await shoot('after');
await browser.close();
server.closeAllConnections();
server.close();
