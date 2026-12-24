import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, cross, dot, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';

const [folder = 'shots', chosen = 'foot,climb,across', sunArg = '0.45', width = '1280', height = '720', stair = '0'] = process.argv.slice(2);
const FRAMES = 10;
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => message.text().includes('AudioContext') || console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await mkdir(folder, { recursive: true });
const { decks, lastCanyon } = await page.evaluate(() => window.ainaion.timber());
const treads = decks[Number(stair) * 2];
const bridges = decks.filter((deck) => Math.hypot(...sub(deck[0], deck.at(-1))) > 9 && deck.length > 20 && Math.abs(Math.hypot(...deck[0]) - Math.hypot(...deck.at(-1))) < 9);
const longest = decks.reduce((best, deck) => (Math.hypot(...sub(deck[0], deck.at(-1))) > Math.hypot(...sub(best[0], best.at(-1))) ? deck : best));
const at = (deck, share) => deck[Math.round(share * (deck.length - 1))];
const middle = scale(treads.reduce(add, [0, 0, 0]), 1 / treads.length);
const nearBridge = bridges.reduce((best, deck) => (Math.hypot(...sub(at(deck, 0.5), middle)) < Math.hypot(...sub(at(best, 0.5), middle)) ? deck : best));
const from = (target, outward, metres, lift) => add(add(target, scale(normalize(outward), metres)), scale(normalize(target), lift));
const flatFrom = (point) => { const up = normalize(point); const away = sub(point, middle); return normalize(sub(away, scale(up, dot(away, up)))); };
const beside = (deck) => cross(normalize(sub(deck.at(-1), deck[0])), normalize(at(deck, 0.5)));
const SCENES = {
  foot: { place: 'stairs' },
  ...Object.fromEntries([2, 3, 4, 5, 6].map((visit) => [`visit${visit}`, { place: 'stairs' }])),
  whole: { eye: from(middle, flatFrom(treads.at(-1)), 34, 2), target: middle },
  flight: { stand: at(treads, 0.5), toward: at(treads, 0.42), eye: from(at(treads, 0.5), flatFrom(at(treads, 0.5)), 5.5, 1.4), target: at(treads, 0.48) },
  close: { eye: add(from(at(treads, 0.6), flatFrom(at(treads, 0.6)), 1.6, 1.5), scale(normalize(sub(at(treads, 0.64), at(treads, 0.6))), 1.5)), target: at(treads, 0.58) },
  climb: { stand: at(treads, 0.5), toward: at(treads, 0.45) },
  top: { stand: decks[Number(stair) * 2 + 1][1], toward: nearBridge[0] },
  across: { stand: at(nearBridge, 0.3), toward: at(nearBridge, 0.9) },
  span: { eye: from(at(nearBridge, 0.5), beside(nearBridge), 26, 3), target: at(nearBridge, 0.5) },
  plank: { eye: from(at(nearBridge, 0.4), beside(nearBridge), 2.6, 1.6), target: at(nearBridge, 0.45) },
  long: { eye: from(at(longest, 0.5), beside(longest), 95, 30), target: at(longest, 0.5) },
  outset: { stand: at(longest, 0.01), toward: at(longest, 0.4) },
  midway: { stand: at(longest, 0.4), toward: at(longest, 0.9) },
  high: { eye: from(middle, flatFrom(treads[0]), 60, 75), target: middle },
  last: { stand: lastCanyon.at, toward: add(lastCanyon.at, lastCanyon.facing) },
  end: { eye: add(from(lastCanyon.at, scale(lastCanyon.facing, 1), 16, 7), scale(cross(lastCanyon.facing, normalize(lastCanyon.at)), 9)), target: lastCanyon.at },
  far: { eye: from(middle, flatFrom(treads[0]), 130, 8), target: middle },
};
const heightAt = (up, seconds) => dot(up, sunDirection(seconds));
for (const name of chosen.split(',')) {
  const scene = SCENES[name];
  const now = await page.evaluate(() => window.ainaion.state().seconds);
  const up = normalize(scene.target ?? scene.stand ?? middle);
  let wait = 0;
  while (wait < DAY_SECONDS && !(heightAt(up, now + wait) >= Number(sunArg) && heightAt(up, now + wait + 1) < Number(sunArg))) wait += 1;
  const image = await page.evaluate(async (shot) => {
    const world = window.ainaion;
    world.watchFrom(null);
    world.skip(shot.wait % shot.day);
    if (shot.place) document.querySelector(`[data-place="${shot.place}"]`).click();
    else if (shot.stand) world.perchAt(shot.stand, shot.toward.map((value, axis) => value - shot.stand[axis]));
    else world.standAt(shot.target);
    world.advance(1);
    if (shot.stand) world.setView(1, 0.75, 0);
    if (shot.eye) world.watchFrom(shot.eye, shot.target);
    for (let frame = 0; frame < shot.frames; frame++) await world.capture(shot.width, shot.height);
    return world.capture(shot.width, shot.height);
  }, { ...scene, wait, day: DAY_SECONDS, frames: FRAMES, width: Number(width), height: Number(height) });
  await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  const { position } = await page.evaluate(() => window.ainaion.state());
  console.log(name, 'height', Math.hypot(...position).toFixed(2), scene.stand ? `wanted ${Math.hypot(...scene.stand).toFixed(2)}` : '');
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
browser.process().kill();
server.closeAllConnections();
server.close();
process.exit(failure ? 1 : 0);
