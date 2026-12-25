import puppeteer from 'puppeteer-core';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { browserArgs, browserPath } from './browser-path.mjs';

const [output = 'medusa.png', looks = '{}', seconds = '40', width = '760', height = '1200', frames = '24'] = process.argv.slice(2);
const html = await readFile('dist/medusa.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs });
const page = await browser.newPage();
page.on('console', (message) => console.log(message.text()));
page.on('pageerror', ({ message }) => console.log(`FAIL: ${message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading');
const shots = [JSON.parse(looks)].flat();
for (const [index, look] of shots.entries()) {
  const picture = await page.evaluate((wanted, at, w, h, n) => {
    window.medusa.look(wanted);
    return window.medusa.shoot(wanted.seconds ?? at, w, h, n);
  }, look, Number(seconds), Number(width), Number(height), Number(frames));
  await writeFile(shots.length === 1 ? output : output.replace('.png', `-${index}.png`), Buffer.from(picture, 'latin1'));
}
console.log(JSON.stringify(await page.evaluate(() => window.medusa.costs())));
await browser.close();
server.closeAllConnections();
server.close();
