/** @central Pictures of the being in a gale inside a temple, facing four ways: `node scripts/shoot-shelter.mjs <folder> <x,y,z>`. Its hands stay down in every one. */
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'shelter-shots', at = '-0.793959,0.562080,-0.231724'] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
await mkdir(folder, { recursive: true });
await page.setViewport({ width: 960, height: 540 });
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen&gale&at=${at}`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await page.evaluate(() => window.ainaion.advance(10));
for (const key of ['KeyW', 'KeyD', 'KeyS', 'KeyA']) {
  await page.keyboard.down(key);
  await page.evaluate(() => window.ainaion.advance(0.7));
  await page.keyboard.up(key);
  const image = await page.evaluate(() => {
    window.ainaion.advance(5);
    document.querySelectorAll('.veil, .hint').forEach((element) => element.remove());
    window.ainaion.setView(0.5, 2.2, 0);
    return window.ainaion.capture(960, 540);
  });
  await writeFile(`${folder}/${key}.png`, Buffer.from(image.split(',')[1], 'base64'));
}
await browser.close();
server.closeAllConnections();
server.close();
