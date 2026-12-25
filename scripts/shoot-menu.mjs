/** @central Opens the real page, opens its menu and photographs every slide over the living world, then says how fast frames come with the menu open and closed: npm run shot:menu -- folder 1280 720 at=x,y,z */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'shots/menu', width = '1280', height = '720', ratio = '1'] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
await mkdir(folder, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.setViewport({ width: Number(width), height: Number(height), deviceScaleFactor: Number(ratio) });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
const wait = (frames) =>
  page.evaluate(async (count) => {
    for (let frame = 0; frame < count; frame++) await new Promise(requestAnimationFrame);
  }, frames);
const frameTimes = () =>
  page.evaluate(async () => {
    const times = [];
    let before = await new Promise(requestAnimationFrame);
    for (let frame = 0; frame < 60; frame++) {
      const now = await new Promise(requestAnimationFrame);
      times.push(now - before);
      before = now;
    }
    times.sort((a, b) => a - b);
    return { middle: times[30].toFixed(1), slowest: times[57].toFixed(1) };
  });
await wait(150);
const report = [['closed', await frameTimes()]];
await page.keyboard.press('Escape');
await wait(80);
const slides = await page.$$eval('.slide', (each) => each.length);
for (let slide = 0; slide < slides; slide++) {
  await writeFile(`${folder}/${slide + 1}.png`, await page.screenshot());
  report.push([`slide ${slide + 1}`, await frameTimes()]);
  if (slide === slides - 1) break;
  await page.keyboard.press('ArrowRight');
  await wait(8);
  if (slide === 0) await writeFile(`${folder}/turning.png`, await page.screenshot());
  await wait(40);
}
report.forEach(([name, { middle, slowest }]) => console.log(`${name}: ${middle} ms a frame, slowest twentieth ${slowest} ms`));
await browser.close();
server.closeAllConnections();
server.close();
