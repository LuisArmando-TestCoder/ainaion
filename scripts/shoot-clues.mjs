/** @central Photographs the stones with clues, each from where a reader stands, in the built page: node scripts/shoot-clues.mjs folder [clue,clue|all] [width] [height] [metres before the stone] [least height of the sun]. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { paintTemplePlainly } from './plain-temple.mjs';
import { add, cross, dot, normalize, scale } from '../src/engine/math/vec3.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';

const [folder = 'shots', chosen = 'all', width = '640', height = '360', before = '5', brightest = '0.35'] = process.argv.slice(2);
const FRAMES = 2;
const html = await readFile(process.env.PAGE ?? 'dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 300000 });
try {
  const page = await browser.newPage();
  page.on('console', (message) => message.text().includes('AudioContext') || console.log(`[console] ${message.text().slice(0, 900)}`));
  page.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
  if (process.platform !== 'darwin') await page.evaluateOnNewDocument(paintTemplePlainly);
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
  await mkdir(folder, { recursive: true });
  const { stones, milliseconds } = await page.evaluate(() => ({ stones: window.ainaion.clues().stones, milliseconds: window.ainaion.state().buildMilliseconds.clues }));
  console.log(`${stones.length} stones placed in ${Math.round(milliseconds)} ms: ${stones.map(({ clue }) => clue).join(' ')}`);
  for (const { clue, root, up, out, across } of stones.filter((stone) => chosen === 'all' || chosen.split(',').includes(stone.clue))) {
    const now = await page.evaluate(() => window.ainaion.state().seconds);
    const sunAt = (wait) => dot(up, sunDirection(now + wait));
    const waits = Array.from({ length: Math.floor(DAY_SECONDS / 4) }, (_, index) => index * 4);
    const highest = Math.max(...waits.map(sunAt));
    const wait = Number(brightest) < 0 ? waits.find((each) => sunAt(each) < Number(brightest)) ?? 0 : waits.find((each) => sunAt(each) >= Math.min(Number(brightest), highest));
    const metres = Number(before);
    const eye = add(root, add(scale(out, metres), add(scale(up, 1.9), scale(across, 0.5))));
    const image = await page.evaluate(async (shot) => {
      const world = window.ainaion;
      world.watchFrom(null);
      world.skip(shot.wait);
      world.standAt(shot.stands, shot.facing);
      world.advance(1);
      world.watchFrom(shot.eye, shot.target);
      for (let frame = 0; frame < shot.frames; frame++) await world.capture(shot.width, shot.height);
      return world.capture(shot.width, shot.height);
    }, { wait, stands: normalize(add(root, add(scale(out, metres * 0.45), scale(cross(up, out), -2)))), facing: scale(out, -1), eye, target: add(root, scale(up, 1.25)), frames: FRAMES, width: Number(width), height: Number(height) });
    await writeFile(`${folder}/${clue}.png`, Buffer.from(image.split(',')[1], 'base64'));
    console.log(clue);
  }
  const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
  if (failure) console.log(`[failed] ${failure}`);
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
