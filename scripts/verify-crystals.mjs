/** @central Looks at the crystals round the tree of light from near and far on a stage of their own. Fails when a shader is refused, when light bends otherwise than in physics books, when a crystal far away or behind a wall still has the picture copied for it, or when one close by does not. Give it a folder to keep the pictures, and the names of the sights to take. */
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const TEXTURES_COPIED = 2;
const SIGHTS = {
  near: { cluster: 3, metres: 4.2, turn: 0.4, high: 0.8, copies: TEXTURES_COPIED },
  figure: { cluster: 3, metres: 2.3, turn: 0.9, high: 0.35, figure: true, copies: TEXTURES_COPIED },
  above: { cluster: 8, metres: 4, turn: 4, high: 3, copies: TEXTURES_COPIED },
  middle: { cluster: 3, metres: 18, turn: 0.4, high: 2, copies: TEXTURES_COPIED },
  far: { cluster: 3, metres: 90, turn: 0.4, high: 6, copies: 0 },
  hidden: { cluster: 3, metres: 10, turn: 0.4, high: 0.8, wall: true, frames: 6, copies: 0 },
};
const [folder, asked, width = '800', height = '450'] = process.argv.slice(2);

const bundle = await build({ entryPoints: ['verify/crystal-stage.ts'], bundle: true, format: 'esm', write: false, outdir: 'verify-out', loader: { '.bin': 'binary' } });
const server = createServer((_, response) => response.end(`<!doctype html><script type="module">${bundle.outputFiles[0].text}</script>`));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ protocolTimeout: 600000, executablePath: browserPath(), headless: 'new', args: browserArgs });
const page = await browser.newPage();
page.on('console', (message) => message.type() !== 'log' && console.log(`page: ${message.text()}`));
page.on('pageerror', (error) => console.log(`page: ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.crystalStage !== undefined, { timeout: 240000 });
const wrong = await page.evaluate(() => window.crystalStage.wrongLight());
if (wrong.length > 0) process.exitCode = 1;
console.log([`${wrong.length > 0 ? 'FAIL' : 'ok'} light against the books`, ...wrong].join('\n  '));
for (const [name, { copies: due, ...sight }] of Object.entries(SIGHTS).filter(([name]) => !asked || asked.split(',').includes(name))) {
  const { png, errors, copies, triangles, milliseconds } = await page.evaluate((from, size) => window.crystalStage.photograph(from, ...size), sight, [Number(width), Number(height)]);
  const complaints = [...(copies === due ? [] : [`${copies} textures were copied, ${due} are due`]), ...errors.slice(0, 3).map((error) => error.slice(0, 1500))];
  if (complaints.length > 0) process.exitCode = 1;
  console.log([`${complaints.length > 0 ? 'FAIL' : 'ok'} ${name}, ${copies} copies, ${triangles} triangles, ${milliseconds.toFixed(0)} ms for the large ones`, ...complaints].join('\n  '));
  if (!folder) continue;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, `${name}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
await browser.close();
server.closeAllConnections();
server.close();
