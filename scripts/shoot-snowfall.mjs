import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'snowfall', hours = 'noon,dusk,midnight', place = 'snow', settleArg = '3', stepArg = '0.0333'] = process.argv.slice(2);
const SIZE = { width: 1152, height: 648 };
await mkdir(folder, { recursive: true });
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => console.log(`[console] ${message.text()}`));
page.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await page.evaluate(() => window.ainaion.advance(1));
for (const hour of hours.split(',')) {
  console.log(`${hour}, ${process.uptime().toFixed(0)} s in`);
  const picture = await page.evaluate(async (at, when, settle, step, { width, height }) => {
    document.querySelector(`[data-place="${at}"]:not([data-hour])`).click();
    document.querySelector(`[data-hour="${when}"]:not([data-place])`).click();
    window.ainaion.advance(2);
    for (let frame = 0; frame < settle; frame++) {
      window.ainaion.advance(step);
      await window.ainaion.capture(width, height);
    }
    return window.ainaion.capture(width, height);
  }, place, hour, Number(settleArg), Number(stepArg), SIZE);
  await writeFile(`${folder}/${place}-${hour}.png`, Buffer.from(picture.split(',')[1], 'base64'));
}
await browser.close();
server.closeAllConnections();
server.close();
