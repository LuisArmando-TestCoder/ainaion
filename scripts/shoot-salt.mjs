import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
const [folder, hours = 'noon,dusk,midnight', turns = '0,3.14', pitch = '-0.04'] = process.argv.slice(2);
await mkdir(folder, { recursive: true });
const html = await readFile(process.env.PAGE ?? 'dist/index.html');
const server = createServer((_, r) => r.end(html));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
let said = 0;
page.on('console', (m) => !m.text().includes('AudioContext') && said++ < 12 && console.log(`[console] ${m.text().slice(0, 900)}`));
page.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
console.log('loaded', process.uptime().toFixed(0), await page.evaluate(() => Object.keys(window.ainaion).join()));
await page.evaluate(() => window.ainaion.advance(1));
for (const hour of hours.split(',')) for (const turn of turns.split(',').map(Number)) {
  const picture = await page.evaluate(async (when, turn, pitch) => {
    document.querySelector('[data-place="salt"]').click();
    document.querySelector(`[data-hour="${when}"]:not([data-place])`).click();
    window.ainaion.advance(2);
    window.ainaion.lookTo?.(turn, pitch);
    for (let i = 0; i < 4; i++) { window.ainaion.advance(0.033); await window.ainaion.capture(1152, 648); }
    return window.ainaion.capture(1152, 648);
  }, hour, turn, Number(pitch));
  await writeFile(`${folder}/${hour}-${turn}.png`, Buffer.from(picture.split(',')[1], 'base64'));
  console.log(hour, turn, process.uptime().toFixed(0));
}
await browser.close();
server.closeAllConnections();
server.close();
