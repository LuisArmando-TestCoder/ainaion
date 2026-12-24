/** @central Opens a built page as a visitor does, walks ahead for a while and keeps a picture every few seconds: node scripts/film-stairs.mjs page.html folder */
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { browserArgs, browserPath } from './browser-path.mjs';

const [file = 'dist/index.html', folder = 'shots/live', shots = '8', every = '4'] = process.argv.slice(2);
const html = await readFile(file);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
await page.setViewport({ width: 960, height: 540 });
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await mkdir(folder, { recursive: true });
for (let shot = 0; shot < Number(shots); shot++) {
  await pause(Number(every) * 1000);
  await writeFile(`${folder}/${shot}.png`, await page.screenshot());
  console.log(shot, await page.evaluate(() => document.body.dataset.state));
  if (shot === 3) await page.keyboard.down('w');
}
browser.process().kill();
server.closeAllConnections();
process.exit(0);
