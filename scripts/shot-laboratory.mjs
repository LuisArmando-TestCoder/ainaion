import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { keepPictures, showStill } from './stills.mjs';

const [folder = 'dist/laboratory-shots', wide = '1280', tall = '720', wanted = 'molecule,atoms,pairs,shelf,method'] = process.argv.slice(2);
const html = await readFile('dist/laboratory.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 120000 });
const page = await browser.newPage();
page.on('console', (message) => console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.evaluateOnNewDocument(keepPictures);
await page.setViewport({ width: Number(wide), height: Number(tall) });
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await mkdir(folder, { recursive: true });
const settle = () => page.waitForFunction(() => window.laboratory.bench.picture().reading?.isComplete, { timeout: 60000, polling: 60 });
await page.waitForFunction(() => window.laboratory, { timeout: 20000 });
await settle();
for (const name of wanted.split(',')) {
  if (name === 'shelf') {
    for (const recipe of [{ H: 2, O: 1 }, { C: 2, H: 6, O: 1 }, { Na: 1, Cl: 1 }, { C: 6, H: 6 }, { S: 1, F: 6 }, { C: 1, H: 4 }]) {
      await page.evaluate((next) => window.laboratory.bench.fill(next), recipe);
      await settle();
      await page.evaluate(() => window.laboratory.bench.make());
    }
  }
  await page.evaluate((next) => window.laboratory.goTo(next), name);
  await page.evaluate(async () => {
    for (let frame = 0; frame < 8; frame++) await new Promise(requestAnimationFrame);
  });
  if (name === 'shelf') await page.waitForFunction(() => [...document.querySelectorAll('.shelved .wire')].every((each) => each.firstElementChild), { timeout: 30000 });
  if (name === 'molecule') {
    await page.evaluate(() => window.laboratory.draw());
    await page.evaluate(showStill, '#molecule-view');
  }
  await page.screenshot({ path: `${folder}/${name}-${wide}.png` });
}
await browser.close();
server.closeAllConnections();
server.close();
