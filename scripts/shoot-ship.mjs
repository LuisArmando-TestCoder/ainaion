import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';

const VIEWS = {
  whole: { from: [-18, 7, 20], at: [0, 0, 2.5] },
  side: { from: [-14, 2.5, 3], at: [0, 0.3, 1] },
  behind: { from: [9, 5, -17], at: [0, 0, -3] },
  wing: { from: [9, 5.5, 3], at: [5.5, 0.8, -3] },
  close: { from: [-4.4, 2.6, 7], at: [-2, 0.2, 2] },
  canopy: { from: [2.2, 2.9, 8.4], at: [0, 0.8, 5] },
  under: { from: [5, -3, 9], at: [1, 0, 1] },
  nose: { from: [0, 1.42, 5.95], at: [0, 1.42, 20] },
  far: { from: [-60, 25, 60], at: [0, 0, 0] },
  back: { from: [0, 1.42, 5.95], at: [1.2, 1.3, 4] },
  tile: { from: [-1.2, 1.9, 4], at: [-0.2, 0.7, 2.2] },
};
const [folder = 'shots', chosen = Object.keys(VIEWS).join(','), hour = 'noon', page_ = 'dist/index.html', width = '1280', height = '720'] = process.argv.slice(2);
const FLYING = { flock: [9, 5, 10], 'flock-far': [40, 10, 30] };

const html = await readFile(page_);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => message.text().includes('AudioContext') || console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await mkdir(folder, { recursive: true });
await page.evaluate((hour, up) => {
  window.ainaion.advance(0.5);
  document.querySelector('[data-place="great-ship"]').click();
  document.querySelector(`[data-hour="${hour}"]:not([data-place])`).click();
  window.ainaion.advance(1);
  if (up > 0) window.ainaion.raiseGreatShip(up);
}, hour, Number(process.env.UP ?? 0));
for (const name of chosen.split(',')) {
  const image = await page.evaluate(async (view, standpoint, width, height) => {
    if (standpoint) window.ainaion.watchShip(0, standpoint);
    else window.ainaion.watchGreatShip(view.from, view.at);
    window.ainaion.advance(0.05);
    for (let frame = 0; frame < 12; frame++) await window.ainaion.capture(width, height);
    return window.ainaion.capture(width, height);
  }, VIEWS[name], FLYING[name], Number(width), Number(height));
  await writeFile(`${folder}/${name}-${hour}.png`, Buffer.from(image.split(',')[1], 'base64'));
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
browser.process().kill();
server.closeAllConnections();
server.close();
process.exit(failure ? 1 : 0);
