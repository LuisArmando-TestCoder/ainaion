import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const [folder = 'opening', roomArg = '0.4,1.2,2,3.4', worldArg = '0.3,0.7,1.1,1.6,2.2,3,4.5', keys = '', page_ = 'dist/index.html', size = '640x360'] = process.argv.slice(2);
const times = (list) => list.split(',').filter(Boolean).map(Number);
const [width, height] = size.split('x').map(Number);
await mkdir(folder, { recursive: true });
const html = await readFile(page_);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.setViewport({ width: 1280, height: 720 });
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen=opening`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
const failure = () => page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (await failure()) console.log(`[failed] ${await failure()}`);

const film = async (name, moments) => {
  let filmed = 0;
  for (const moment of moments) {
    await page.evaluate((seconds) => window.ainaion.advance(seconds), moment - filmed);
    filmed = moment;
    const image = await page.evaluate((w, h) => window.ainaion.capture(w, h), width, height);
    await writeFile(join(folder, `${name}-${moment.toFixed(2)}.png`), Buffer.from(image.split(',')[1], 'base64'));
    if (await failure()) console.log(`[failed] ${await failure()}`);
  }
};
for (const key of keys.split(',').filter(Boolean)) await page.keyboard.down(key);
await film('room', times(roomArg));
if (worldArg) {
  await page.evaluate(async () => {
    window.ainaion.enterWorld();
    for (let picture = 0; picture < 6; picture++) await window.ainaion.capture(64, 36);
  });
  await film('world', times(worldArg));
}
await browser.close();
server.close();
