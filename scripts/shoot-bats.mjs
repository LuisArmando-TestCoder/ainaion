import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, normalize, scale } from '../src/engine/math/vec3.ts';
import { batsLiveAt } from '../src/app/caves/bat-play.ts';

const [folder = 'dist/bats', shots = '6', width = '960', height = '540'] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => message.text().includes('AudioContext') || console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading' && (document.body.dataset.state === 'failed' || window.ainaion?.caves()), { timeout: 300000 });
await mkdir(folder, { recursive: true });
const caves = await page.evaluate(() => window.ainaion.caves());
const { up, across, inward, radius, places } = caves;
const inCave = ([x, y, z]) => scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
const blue = places.filter(({ chamber }) => chamber !== undefined && batsLiveAt(chamber));
for (const { along, walk, chamber } of blue) {
  const stand = inCave(walk[Math.floor(walk.length / 4)]);
  const facing = add(scale(across, along[0]), scale(inward, along[1]));
  await page.evaluate(([where, along]) => window.ainaion.perchAt(where, along), [stand, facing]);
  for (let shot = 0; shot < Number(shots); shot++) {
    const { image, seen } = await page.evaluate(async ({ size, skips }) => {
      const world = window.ainaion;
      const { up: top, across: side, inward: deep, radius: from } = world.caves();
      const local = () => {
        const { position } = world.state();
        const dot = (a) => a[0] * position[0] + a[1] * position[1] + a[2] * position[2];
        return [(dot(side) * from) / dot(top), Math.hypot(...position) - from, (dot(deep) * from) / dot(top)];
      };
      const nearest = () => Math.min(...world.caves().bats.filter(({ aim }) => aim !== 'over').map(({ at: [x, , z] }) => Math.hypot(x - local()[0], z - local()[2])), Infinity);
      let waited = 0;
      while (nearest() < 1.5 && waited < 90) { world.advance(1 / 60); waited += 1 / 60; }
      while (nearest() > skips && waited < 90) { world.advance(1 / 60); waited += 1 / 60; }
      for (let frame = 0; frame < 3; frame++) await world.capture(...size);
      return { image: await world.capture(...size), seen: { waited, nearest: nearest(), bats: world.caves().bats.length } };
    }, { size: [Number(width), Number(height)], skips: shot % 2 ? 4 : 0.7 });
    await writeFile(`${folder}/blue${chamber}-${shot}.png`, Buffer.from(image.split(',')[1], 'base64'));
    console.log(chamber, shot, JSON.stringify(seen));
  }
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
browser.process().kill();
process.exit(failure ? 1 : 0);
