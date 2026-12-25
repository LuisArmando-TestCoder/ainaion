/** @central Photographs the laboratory over the living world: the world is drawn, slowed and flaring, by the same frame the page draws. Arguments: a new folder, width, height, pages. */
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { keepPictures, showStill } from './stills.mjs';

const [folder = 'dist/ship-laboratory-shots', wide = '1240', tall = '1035', wanted = 'molecule,atoms,pairs,shelf,method'] = process.argv.slice(2);
const SETTLED_FRAMES = 6;
const html = await readFile('dist/laboratory-first.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.evaluateOnNewDocument(keepPictures);
await page.setViewport({ width: Number(wide), height: Number(tall) });
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForSelector('.lab', { timeout: 600000 });
await mkdir(folder, { recursive: true });
await page.evaluate(() => {
  window.ainaion.advance(1);
  window.ainaion.openMenu(2);
});
for (const name of wanted.split(',')) {
  await page.click(`[data-go="${name}"]`);
  await page.evaluate(async (SETTLED_FRAMES) => {
    const places = () => [...document.querySelectorAll('.lab [data-glass]')].map((pane) => pane.getBoundingClientRect().left).join();
    for (let [still, before] = [0, '']; still < SETTLED_FRAMES; before = places()) {
      await new Promise(requestAnimationFrame);
      still = places() === before ? still + 1 : 0;
    }
    const [ask, held] = [window.requestAnimationFrame.bind(window), []];
    window.requestAnimationFrame = (call) => held.push(call);
    window.goOn = () => {
      window.requestAnimationFrame = ask;
      held.forEach((call) => ask(call));
      document.querySelectorAll('#world, #molecule-view').forEach((canvas) => {
        canvas.still?.remove();
        delete canvas.still;
      });
    };
    window.ainaion.showFrame(1 / 60);
  }, SETTLED_FRAMES);
  await page.evaluate(showStill, '#world');
  await page.evaluate(showStill, '#molecule-view');
  await page.screenshot({ path: `${folder}/${name}-${wide}.png` });
  await page.evaluate(() => window.goOn());
  console.log(`${folder}/${name}-${wide}.png`);
}
await browser.close();
server.closeAllConnections();
server.close();
