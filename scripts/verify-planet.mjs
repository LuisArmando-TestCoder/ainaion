/** @central Stands on a planet eleven times as wide as the first one, on a real graphics card. Fails when the ground the shaders read near the eyes is not the ground the being walks on, when a picture costs more triangles than it may, when the far clouds have the soft edges of smoke, or when the card reports an error. `node scripts/verify-planet.mjs <folder>` also keeps the pictures. */
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const LIMITS = { closeMetres: 5e-3, farMetres: 25, triangles: 900000 };
const SIZE = [640, 360];
const folder = process.argv[2];
const ALOFT = [{ on: 'voluna', thing: 'giant', narrowed: 1 }, { on: 'voluna', thing: 'hole', narrowed: 12 }];
const FAR_CLOUDS = { ahead: [0.3, 0.25, 1], beside: [1, 0.2, -0.2] };
const LEAST_LIGHT = 0.2;
const FIRM_EDGE = 3;

const bundle = await build({ entryPoints: ['verify/planet-stage.ts'], bundle: true, format: 'esm', write: false, outdir: 'verify-out', loader: { '.bin': 'binary' } });
const server = createServer((_, response) => response.end(`<!doctype html><script type="module">${bundle.outputFiles[0].text}</script>`));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ protocolTimeout: 600000, executablePath: browserPath(), headless: 'new', args: browserArgs });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`page: ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.planetStage !== undefined);
let failed = false;
const report = (isOk, text) => {
  failed ||= !isOk;
  console.log(`${isOk ? 'ok' : 'FAIL'} ${text}`);
};
for (const sight of await page.evaluate(() => window.planetStage.sights)) {
  const { close, farthest, tiles } = await page.evaluate((name) => window.planetStage.measureTiles(name), sight);
  report(close <= LIMITS.closeMetres && farthest <= LIMITS.farMetres, `${sight}: ${tiles} tiles, the ground read near the eyes ${close.toExponential(2)} m from the ground walked on, ${farthest.toFixed(1)} m at the far side of the planet`);
  const { png, triangles, drawn, errors } = await page.evaluate((name, size) => window.planetStage.photograph(name, ...size), sight, SIZE);
  report(errors.length === 0 && drawn > 0 && triangles <= LIMITS.triangles, `${sight}: ${drawn} tiles drawn, ${triangles} triangles${errors.map((error) => `\n  ${error}`).join('')}`);
  if (!folder) continue;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, `${sight.replaceAll(' ', '-')}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
for (const { on, thing, narrowed } of ALOFT) {
  const { png, brightest, errors } = await page.evaluate((...asked) => window.planetStage.photographHeavens(...asked), on, thing, narrowed, ...SIZE);
  report(errors.length === 0 && brightest > LEAST_LIGHT, `the ${thing} over ${on} shines ${brightest.toFixed(2)} at its brightest${errors.map((error) => `\n  ${error}`).join('')}`);
  if (folder) await writeFile(join(folder, `the-${thing}-over-${on}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
for (const [side, toward] of Object.entries(FAR_CLOUDS)) {
  const { png, brightest, edgeRows, errors } = await page.evaluate((...asked) => window.planetStage.photographFarClouds(...asked), 'voluna', toward, ...SIZE);
  report(errors.length === 0 && brightest > LEAST_LIGHT && edgeRows <= FIRM_EDGE, `the far clouds of voluna ${side} shine ${brightest.toFixed(2)} at their brightest and their edges are ${edgeRows} rows wide${errors.map((error) => `\n  ${error}`).join('')}`);
  if (folder) await writeFile(join(folder, `the-far-clouds-${side}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
for (const on of ['voluna', 'large']) {
  const { png, brightest, errors } = await page.evaluate((...asked) => window.planetStage.photographLeap(...asked), on, ...SIZE);
  report(errors.length === 0 && brightest > LEAST_LIGHT, `the leap away from ${on} shines ${brightest.toFixed(2)} at its brightest${errors.map((error) => `\n  ${error}`).join('')}`);
  if (folder) await writeFile(join(folder, `the-leap-from-${on}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
await browser.close();
server.closeAllConnections();
server.close();
process.exit(failed ? 1 : 0);
