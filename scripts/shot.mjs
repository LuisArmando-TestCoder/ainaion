import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';

const [output = 'shot.png', secondsArg = '20', zoomArg = '1', orbitArg = '0', query = ''] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist'],
  protocolTimeout: 600000,
});
const page = await browser.newPage();
page.on('console', (message) => console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.setViewport({ width: 1280, height: 720 });
await page.goto(`http://127.0.0.1:${port}/?frozen${query ? `&${query}` : ''}`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
await page.evaluate((seconds) => window.ainaion.advance(seconds), Number(secondsArg));
const steering = new URLSearchParams(query);
const heldKeys = steering.get('keys')?.split(',') ?? [];
for (const key of heldKeys) await page.keyboard.down(key);
const held = Number(steering.get('hold') ?? 0);
await page.evaluate((seconds) => window.ainaion.growTree(seconds), Number(steering.get('tree') ?? 0));
if (steering.has('film')) {
  await page.evaluate(async (seconds) => {
    for (let filmed = 0; filmed < seconds; filmed += 1 / 30) {
      window.ainaion.advance(1 / 30);
      await window.ainaion.capture(64, 36);
    }
  }, held);
} else {
  await page.evaluate((seconds) => window.ainaion.advance(seconds), held);
}
const state = await page.evaluate(async (zoom, orbit) => {
  document.querySelectorAll('.veil, .hint').forEach((element) => element.remove());
  window.ainaion.setView(zoom, orbit, Number(new URLSearchParams(location.search).get('pitch') ?? 0));
  const watch = new URLSearchParams(location.search).get('watchCreature');
  if (watch !== null) window.ainaion.watchCreature(Number(watch));
  for (let frame = 0; frame < Number(new URLSearchParams(location.search).get('settle') ?? 0); frame++) await window.ainaion.capture(64, 36);
  const image = await window.ainaion.capture(1280, 720);
  return { ...window.ainaion.state(), image };
}, Number(zoomArg), Number(orbitArg));
const { image, ...summary } = state;
console.log(JSON.stringify(summary));
const after = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (after) console.log(`[failed] ${after}`);
await writeFile(output, Buffer.from(image.split(',')[1], 'base64'));
await browser.close();
server.close();
