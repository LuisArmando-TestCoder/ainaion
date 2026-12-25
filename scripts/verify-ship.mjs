import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';

const HEIGHTS = [32000, 158000];
const VIEWS = {
  cockpit: { from: [0, 1.42, 5.95], at: [0, 0.8, 14] },
  deck: { from: [-2.6, 3.4, 9], at: [-0.6, 1.2, 1] },
};
const PICTURE = { width: 960, height: 540 };
const FRAMES = 4;
const MOST_SPECKS = 80;
const LEAST_HULL = 0.05;
const BLACK = 6;
const LIT = 40;
const REACH = 4;
const AXES = [[1, 0], [0, 1], [1, 1], [1, -1]];

async function specksIn(view, { width, height }, frames, { black, lit, reach, axes }) {
  window.ainaion.watchGreatShip(view.from, view.at);
  let [specks, bright] = [0, 0];
  for (let frame = 0; frame < frames; frame++) {
    window.ainaion.advance(0.02);
    const picture = new Image();
    picture.src = await window.ainaion.capture(width, height);
    await picture.decode();
    const canvas = new OffscreenCanvas(width, height).getContext('2d');
    canvas.drawImage(picture, 0, 0);
    const { data } = canvas.getImageData(0, 0, width, height);
    const light = (x, y) => Math.max(...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3));
    const meetsHull = (x, y, dx, dy) => Array.from({ length: reach }, (_, step) => light(x + dx * (step + 1), y + dy * (step + 1))).some((beside) => beside > lit);
    for (let y = reach; y < height - reach; y++) {
      for (let x = reach; x < width - reach; x++) {
        const here = light(x, y);
        if (here > lit) bright += 1;
        else if (here <= black && axes.every(([dx, dy]) => meetsHull(x, y, dx, dy) && meetsHull(x, y, -dx, -dy))) specks += 1;
      }
    }
  }
  return { specks, bright: bright / (width * height * frames) };
}

const html = await readFile(process.argv[2] ?? 'dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', ({ message }) => errors.push(message));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 900000 });
await page.evaluate(() => {
  window.ainaion.advance(0.5);
  document.querySelector('[data-place="great-ship"]').click();
  document.querySelector('[data-hour="noon"]:not([data-place])').click();
  window.ainaion.advance(1);
});
for (const metres of HEIGHTS) {
  await page.evaluate((up) => window.ainaion.raiseGreatShip(up), metres);
  for (const [name, view] of Object.entries(VIEWS)) {
    const { specks, bright } = await page.evaluate(specksIn, view, PICTURE, FRAMES, { black: BLACK, lit: LIT, reach: REACH, axes: AXES });
    const isClean = specks <= MOST_SPECKS && bright > LEAST_HULL;
    if (!isClean) process.exitCode = 1;
    console.log(`${isClean ? 'ok' : 'FAIL'} the ship ${metres / 1000} km up, ${name}: ${specks} black specks in ${FRAMES} pictures, ${(bright * 100).toFixed(0)}% of them lit`);
  }
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) errors.push(failure);
errors.forEach((error) => console.log(`FAIL: ${error}`));
if (errors.length > 0) process.exitCode = 1;
await browser.close();
server.closeAllConnections();
server.close();
