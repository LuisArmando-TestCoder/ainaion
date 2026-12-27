import puppeteer from 'puppeteer-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'shots', views = 'wood:path', width = '1184', height = '500', look = '{}', eye = '{}'] = process.argv.slice(2);
const html = await readFile('dist/woodland.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 300000 });
const page = await browser.newPage();
page.on('console', (message) => {
  console.log(message.text().slice(0, 600));
  if (/Invalid|error/i.test(message.text())) process.exitCode = 1;
});
page.on('pageerror', ({ message }) => console.log(`FAIL: ${message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 120000 });
await mkdir(folder, { recursive: true });
for (const each of views.split(',')) {
  const [scene, view] = each.split(':');
  const picture = await page.evaluate((...asked) => window.woodland.shoot(...asked), scene, view, Number(width), Number(height), JSON.parse(eye), JSON.parse(look));
  await writeFile(`${folder}/${scene}-${view}.png`, Buffer.from(picture.split(',')[1], 'base64'));
  if (process.exitCode) break;
  console.log(each, `${process.uptime().toFixed(0)} s`, JSON.stringify(await page.evaluate(() => window.woodland.counted())));
}
await browser.close();
server.closeAllConnections();
server.close();
