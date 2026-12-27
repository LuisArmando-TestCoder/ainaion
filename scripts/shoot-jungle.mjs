/** @central Pictures of the jungle on its small stage, preview/jungle.ts. `node scripts/shoot-jungle.mjs <folder> <views> [width] [height]`, where a view is a name of VIEWS below. */
import puppeteer from 'puppeteer-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { browserArgs, browserPath } from './browser-path.mjs';
import { bundled } from './bundling.mjs';

const lineOf = (kind, forms, tall) => ({ alone: { kind, forms }, eye: [200 + (forms - 1) * 35, 5, 90 - 40 - tall * 0.9], target: [200 + (forms - 1) * 35, tall * 0.45, 90] });
const VIEWS = {
  umbrellas: lineOf('umbrella', 3, 85), spires: lineOf('spire', 2, 120), gnarled: lineOf('gnarled', 2, 38),
  foot: { alone: { kind: 'umbrella', forms: 1 }, eye: [184, 2.1, 70], target: [200, 6, 90] },
  bark: { alone: { kind: 'umbrella', forms: 1 }, eye: [194, 9, 80], target: [200, 12, 90] },
  close: { alone: { kind: 'spire', forms: 1 }, eye: [196.5, 1.8, 82.5], target: [200, 2.4, 90] },
  crown: { alone: { kind: 'umbrella', forms: 1 }, eye: [186, 34, 66], target: [204, 52, 91] },
  up: { alone: { kind: 'umbrella', forms: 1 }, eye: [192, 1.8, 78], target: [201, 34, 91] },
  far: { alone: { kind: 'umbrella', forms: 1 }, eye: [200, 6, -110], target: [200, 40, 90] },
  leaves: { alone: { kind: 'parasol', forms: 1 }, eye: [200, 2.2, 83], target: [200, 0.9, 90], hidesGrass: true },
  leavesPassed: { alone: { kind: 'parasol', forms: 1 }, eye: [200, 2.2, 83], target: [200, 0.9, 90], hidesGrass: true, being: [200.7, 90] },
  palm: { alone: { kind: 'fern', forms: 1 }, eye: [200, 2.2, 80], target: [200, 2.6, 90], hidesGrass: true },
  palmPassed: { alone: { kind: 'fern', forms: 1 }, eye: [200, 2.2, 80], target: [200, 2.6, 90], hidesGrass: true, being: [200.7, 90] },
  wild: { eye: [235, 1.9, 118], target: [300, 16, 60] }, deep: { eye: [230, 1.9, 60], target: [300, 14, 120] }, over: { eye: [165, 70, 0], target: [280, 30, 120] },
};

const [folder, chosen = Object.keys(VIEWS).join(), width = '960', height = '540'] = process.argv.slice(2);
const html = (await readFile('preview/jungle.html', 'utf8')).replace('__BUNDLE__', await bundled('preview/jungle.ts').then((script) => () => script));
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 300000 });
const page = await browser.newPage();
page.on('console', (message) => {
  console.log(message.text().slice(0, 900));
  if (/Invalid|error/i.test(message.text())) process.exitCode = 1;
});
page.on('pageerror', ({ message }) => console.log(`FAIL: ${message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 240000 });
if (await page.evaluate(() => document.body.dataset.state) === 'failed') process.exit(1);
await mkdir(folder, { recursive: true });
for (const name of chosen.split(',')) {
  const { picture, drawn } = await page.evaluate((...asked) => window.jungle.shoot(...asked), VIEWS[name], Number(width), Number(height));
  await writeFile(`${folder}/${name}.png`, Buffer.from(picture.split(',')[1], 'base64'));
  console.log(name, `${drawn} triangles`, `${process.uptime().toFixed(0)} s`);
}
await browser.close();
server.closeAllConnections();
server.close();
