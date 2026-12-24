import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';

const VIEWS = {
  molecule: { place: 'grass', hour: 'dusk' },
  atoms: { place: 'sand', hour: 'dusk' },
  pairs: { place: 'path', hour: 'midnight' },
  shelf: { place: 'snow', hour: 'dusk' },
  method: { place: 'grass', hour: 'dawn' },
};
const [folder = 'dist/backdrops', wanted = Object.keys(VIEWS).join(','), wide = '1280', tall = '720'] = process.argv.slice(2);

const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await mkdir(folder, { recursive: true });
await page.evaluate(() => document.querySelector('[data-cheat=eyes]').click());
for (const name of wanted.split(',')) {
  const image = await page.evaluate(async ({ place, hour }, width, height) => {
    document.querySelector(`[data-place=${place}]:not([data-hour])`).click();
    window.ainaion.advance(1);
    document.querySelector(`.side[data-hour=${hour}]`).click();
    window.ainaion.advance(6);
    for (let frame = 0; frame < 3; frame++) await window.ainaion.capture(64, 36);
    return window.ainaion.capture(width, height);
  }, VIEWS[name], Number(wide), Number(tall));
  await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  console.log(`${folder}/${name}.png`);
}
await browser.close();
server.close();
