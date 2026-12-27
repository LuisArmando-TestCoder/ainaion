/** @central Photographs the towering clouds without the world around them: `npm run preview:clouds && npm run shot:clouds -- folder '{"place":"among"}' 960 540`. A list of views takes one picture of each. */
import puppeteer from 'puppeteer-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'shots', views = '[{"place":"among"},{"place":"ground"},{"place":"above"}]', width = '960', height = '540', frames = '8'] = process.argv.slice(2);
const html = await readFile('dist/clouds.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => console.log(message.text()));
page.on('pageerror', ({ message }) => console.log(`FAIL: ${message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('speed').textContent);
if (failure) throw new Error(failure);
await mkdir(folder, { recursive: true });
for (const [index, view] of [JSON.parse(views)].flat().entries()) {
  const picture = await page.evaluate((wanted, w, h, n) => window.clouds.shoot(wanted, wanted.seconds ?? 0, w, h, n), view, Number(width), Number(height), Number(frames));
  await writeFile(`${folder}/${view.name ?? view.place ?? index}.png`, Buffer.from(picture, 'latin1'));
  console.log(view.name ?? view.place ?? index, JSON.stringify(await page.evaluate(() => window.clouds.costs())));
}
await browser.close();
server.closeAllConnections();
server.close();
