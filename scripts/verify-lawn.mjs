/** @central Looks at a patch of the grass of the rift from several sides, deep in the gorge and on its rim. Fails when a shader is refused or when bare ground shows through the grass. Give it a folder to keep the pictures, and the names of the sights to take. */
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const MOST_BALD = 0.22;
const SIGHTS = {
  gorge: { place: 'gorge', metresUp: 1.7, turn: 0, pitch: -0.3 },
  'gorge-aside': { place: 'gorge', metresUp: 2.6, turn: 1.6, pitch: -0.45 },
  'gorge-back': { place: 'gorge', metresUp: 2.6, turn: 3.1, pitch: -0.45 },
  rim: { place: 'rim', metresUp: 2.2, turn: 0.8, pitch: -0.32 },
};
const [folder, asked, width = '800', height = '450'] = process.argv.slice(2);

const bundle = await build({ entryPoints: ['verify/lawn-stage.ts'], bundle: true, format: 'esm', write: false, outdir: 'verify-out', loader: { '.bin': 'binary' } });
const server = createServer((_, response) => response.end(`<!doctype html><script type="module">${bundle.outputFiles[0].text}</script>`));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ protocolTimeout: 600000, executablePath: browserPath(), headless: 'new', args: browserArgs });
const page = await browser.newPage();
page.on('console', (message) => message.type() !== 'log' && console.log(`page: ${message.text()}`));
page.on('pageerror', (error) => console.log(`page: ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.lawnStage !== undefined, { timeout: 240000 });
for (const [name, sight] of Object.entries(SIGHTS).filter(([name]) => !asked || asked.split(',').includes(name))) {
  const { png, bald, points, errors } = await page.evaluate((from, size) => window.lawnStage.photograph(from, ...size), sight, [Number(width), Number(height)]);
  const complaints = [...(bald > MOST_BALD ? [`${(bald * 100).toFixed(1)}% of the grass is bald, ${MOST_BALD * 100}% at most`] : []), ...errors.slice(0, 3).map((error) => error.slice(0, 1500))];
  if (complaints.length > 0) process.exitCode = 1;
  console.log([`${complaints.length > 0 ? 'FAIL' : 'ok'} ${name}, bald ${(bald * 100).toFixed(1)}%, ${points} points`, ...complaints].join('\n  '));
  if (!folder) continue;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, `${name}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
await browser.close();
server.closeAllConnections();
server.close();
