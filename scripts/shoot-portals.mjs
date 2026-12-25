/** @central Plays the revelation of the pink tree and the making of a portal in a real browser, and keeps a picture of each moment. Give it a folder for the pictures, the way up to where the tree already stands (or nothing, to plant one nearby) and the size of the window. */
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'portal-pictures', treeAt = '', size = '1280x720', query = ''] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
await mkdir(folder, { recursive: true });
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
page.on('console', (message) => message.text().startsWith('The AudioContext') || console.log(`[console] ${message.text()}`));
await page.setViewport({ width, height });
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen${query}`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
const failure = () => page.evaluate(() => (document.body.dataset.state === 'failed' ? document.getElementById('notice').textContent : ''));
const pass = (seconds) => page.evaluate((over) => window.ainaion.advance(over), seconds);
const keep = async (name) => {
  await page.evaluate(async () => {
    for (let frame = 0; frame < 24; frame++) {
      window.ainaion.advance(1 / 60);
      window.ainaion.showFrame(1 / 30);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  await page.screenshot({ path: `${folder}/${name}.png` });
};
const portals = () => page.evaluate(() => {
  const { portals, position } = window.ainaion.state();
  return JSON.stringify({ ...portals, pair: portals.pair && [portals.pair.near.openness, portals.pair.near.origin.map(Math.round), portals.pair.far.origin.map(Math.round)], position: position.map((value) => Number(value.toFixed(1))) });
});
await page.evaluate((at) => {
  const { ainaion } = window;
  const here = ainaion.state().position;
  const up = here.map((value) => value / Math.hypot(...here));
  const aside = Math.hypot(up[2], up[0]);
  const east = [up[2] / aside, 0, -up[0] / aside];
  const place = at ? at.split(',').map(Number) : up.map((value, axis) => value + (east[axis] * 13) / 420);
  const long = Math.hypot(...place);
  const tree = place.map((value) => value / long);
  if (!at) ainaion.plantRevealingTree(tree);
  const from = tree.map((value, axis) => value - (east[axis] * 11) / 420);
  ainaion.standAt(from, east);
  ainaion.trial = { tree, east };
}, treeAt);
await pass(1);
for (let frame = 0; frame < 60; frame++) await page.evaluate(() => window.ainaion.showFrame(1 / 60));
await keep('1-tree');
console.log(await portals());
await page.evaluate(() => {
  const { ainaion } = window;
  const { tree, east } = ainaion.trial;
  ainaion.standAt(tree.map((value, axis) => value - (east[axis] * 6.8) / 420), east);
});
for (const [name, seconds] of [['2-leaves', 1.8], ['3-falls', 1.6], ['4-arrives', 2.2], ['5-leads', 2.2], ['6-opens', 1.4], ['6b-keeps-company', 6]]) {
  await pass(seconds);
  await keep(name);
  console.log(name, await portals(), await failure());
}
await page.keyboard.press('ArrowRight');
await pass(0.1);
await page.keyboard.press('ArrowRight');
await pass(1.5);
await keep('7-turned');
console.log(await portals());
const walkThrough = async (turn) => {
  await page.evaluate((angle) => {
    const { near } = window.ainaion.state().portals.pair;
    const { origin, normal, up } = near;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const ahead = normal.map((value) => -value);
    const aside = [up[1] * ahead[2] - up[2] * ahead[1], up[2] * ahead[0] - up[0] * ahead[2], up[0] * ahead[1] - up[1] * ahead[0]];
    window.ainaion.standAt(origin.map((value, axis) => value + normal[axis] * 2.2), ahead.map((value, axis) => value * c + aside[axis] * s));
  }, turn);
  await pass(0.5);
  const before = await page.evaluate(() => window.ainaion.state().position);
  await page.keyboard.down('KeyW');
  await pass(4.5);
  await page.keyboard.up('KeyW');
  await pass(1);
  const after = await page.evaluate(() => window.ainaion.state().position);
  return Math.hypot(...before.map((value, axis) => value - after[axis]));
};
for (const turn of [0.75, -0.75]) {
  const metres = await walkThrough(turn);
  console.log(`walked ${metres.toFixed(1)} metres`);
  if (metres > 30) break;
}
await keep('8-crossed');
await page.keyboard.press('KeyT');
await pass(1.5);
await keep('9-another');
console.log(await portals(), await failure());
await browser.close();
server.closeAllConnections();
server.close();
