/** @central Pictures of the chalet on its small stage, preview/chalet.ts, without the rest of the planet: `node scripts/shoot-chalet.mjs <folder> <views> <hours> [width] [height] [wish]`, where a view is a name of VIEWS, an hour one of HOURS, and a wish a JSON of the measures of CHALET that shall differ. */
import puppeteer from 'puppeteer-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { browserArgs, browserPath } from './browser-path.mjs';
import { bundled } from './bundling.mjs';

const VIEWS = {
  lake: { eye: [30, 3.2, -11], toward: [2, 3.6, 0.6], spread: 0.62 },
  front: { eye: [22, 2.4, 0.5], toward: [0, 4.4, 0], spread: 0.75 },
  side: { eye: [10, 5, 24], toward: [0, 3.6, 0], spread: 0.7 },
  behind: { eye: [-19, 3, 9], toward: [0, 3.8, 0], spread: 0.75 },
  deck: { eye: [9.6, 1.7, -3.6], toward: [4, 1.9, 1.5], spread: 1.1 },
  salon: { eye: [5.4, 1.65, 3.2], toward: [-0.6, 1.5, -2], spread: 1.15 },
  outlook: { eye: [-0.2, 1.6, 0.4], toward: [6, 1.9, -0.6], spread: 1.15 },
  hearth: { eye: [3.4, 1.5, -0.4], toward: [-0.5, 1.25, -1.6], spread: 0.85 },
  sofa: { eye: [2.2, 1.35, 0.3], toward: [3.2, 0.5, -3], spread: 0.95 },
  table: { eye: [1.6, 1.25, -0.1], toward: [2.7, 0.35, -1.5], spread: 0.7 },
  kitchen: { eye: [-1.5, 1.65, 1.2], toward: [-5.4, 1.2, -2.6], spread: 1.1 },
  loft: { eye: [-1.6, 4.5, 0.5], toward: [-5.6, 3.5, -0.4], spread: 1.15 },
  gallery: { eye: [-1.4, 4.6, 0], toward: [6, 3, 0], spread: 1.15 },
  roof: { eye: [3, 1.7, 0], toward: [2.4, 7, 0.3], spread: 1.2 },
};
const HOURS = {
  noon: { sun: [0.45, 0.8, -0.4], strength: 3.2, day: 1, glow: 0.1, exposure: 0.62 },
  low: { sun: [0.86, 0.33, -0.35], strength: 2.6, day: 0.7, glow: 0.6, exposure: 0.75 },
  dusk: { sun: [0.6, 0.03, -0.9], strength: 0.25, day: 0.16, glow: 0.35, exposure: 1.3 },
  night: { sun: [0.5, -0.4, -0.7], strength: 0, day: 0.01, glow: 0, exposure: 1.4 },
};

const [folder, views = Object.keys(VIEWS).join(), hours = 'low', width = '960', height = '540', wish = ''] = process.argv.slice(2);
const script = await bundled('preview/chalet.ts');
const html = (await readFile('preview/chalet.html', 'utf8')).replace('__BUNDLE__', () => script);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 300000 });
const page = await browser.newPage();
page.on('console', (message) => {
  console.log(message.text().slice(0, 1200));
  if (/Invalid|error/i.test(message.text())) process.exitCode = 1;
});
page.on('pageerror', ({ message }) => { console.log(`FAIL: ${message}`); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${server.address().port}/?wish=${encodeURIComponent(wish)}`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 240000 });
console.log(`ready, ${process.uptime().toFixed(0)} s`);
if (await page.evaluate(() => document.body.dataset.state) === 'failed') process.exitCode = 1;
else {
  await mkdir(folder, { recursive: true });
  for (const view of views.split(',')) for (const hour of hours.split(',')) {
    const picture = await page.evaluate((...asked) => window.chalet.shoot(...asked), VIEWS[view], HOURS[hour], Number(width), Number(height));
    await writeFile(`${folder}/${view}-${hour}.png`, Buffer.from(picture.split(',')[1], 'base64'));
    console.log(view, hour, `${process.uptime().toFixed(0)} s`);
  }
}
await browser.close();
server.closeAllConnections();
server.close();
