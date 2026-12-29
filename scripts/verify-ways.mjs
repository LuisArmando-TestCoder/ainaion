/** @central Stands by the rivers, falls and bridges of Voluna, on a graphics card. Fails when a shader or a draw is refused, when a river view shows no water or a bridge view no bridge, or when they cost more triangles than they may. `node scripts/verify-ways.mjs [folder] [sights]` also keeps the pictures. */
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const MOST = { built: 130000, wet: 40000 };
const OF_WATER = ['fall', 'lip', 'source', 'river', 'mouth', 'above'];
const OF_BRIDGES = ['planks', 'railed', 'arched', 'stone', 'fortress', 'gate', 'setsOut', 'goesOn', 'meetsPath', 'span', 'walk', 'merlons', 'pier', 'tower', 'stairway', 'well', 'curtain'];
const SIZE = [960, 480];
const [folder, asked] = process.argv.slice(2);

const bundle = await build({ entryPoints: ['verify/ways-stage.ts'], bundle: true, format: 'esm', write: false, outdir: 'verify-out', loader: { '.bin': 'binary' } });
const server = createServer((_, response) => response.end(`<!doctype html><script type="module">${bundle.outputFiles[0].text}</script>`));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ protocolTimeout: 600000, executablePath: browserPath(), headless: 'new', args: browserArgs });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`page: ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.waysStage !== undefined);
let failed = false;
for (const name of (await page.evaluate(() => window.waysStage.sights)).filter((name) => !asked || asked.split(',').includes(name))) {
  const { png, built, wet, errors } = await page.evaluate((sight, size) => window.waysStage.photograph(sight, ...size), name, SIZE);
  const isOk = errors.length === 0 && built <= MOST.built && wet <= MOST.wet && (wet > 0 || !OF_WATER.includes(name)) && (built > 0 || !OF_BRIDGES.includes(name));
  failed ||= !isOk;
  console.log(`${isOk ? 'ok' : 'FAIL'} ${name}: ${Math.round(built)} triangles of bridges, ${Math.round(wet)} of water${errors.slice(0, 3).map((error) => `\n  ${error.slice(0, 700)}`).join('')}`);
  if (!folder) continue;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, `${name}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
await browser.close();
server.closeAllConnections();
server.close();
process.exit(failed ? 1 : 0);
