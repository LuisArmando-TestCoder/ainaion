/** @central Pictures of the little white giant in the built page: waiting in its hall, beside him on the land, running with him, going through a portal and meeting a great one. Each picture is named after its scene; pass the scenes wanted, comma apart. */
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { faceOwnPortal, openOwnPortal } from './own-portal.mjs';
import { add, cross, distanceBetween, dot, normalize, rotateAround, scale, sub } from '../src/engine/math/vec3.ts';
import { gardenDoors } from '../src/engine/world/index.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const CAMERA_TURN = 0.75;
const STANDS_OFF = 3.5;

const [folder = 'shots', chosen = 'waits,close,land,runs,meets', width = '960', height = '540', frames = '6'] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
process.on('uncaughtException', (error) => { console.log(error.message); browser.process().kill(); process.exit(1); });
const page = await browser.newPage();
page.on('console', (message) => message.text().includes('AudioContext') || console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await mkdir(folder, { recursive: true });
const state = () => page.evaluate(() => { const { position, seconds, littleGiant, giants } = window.ainaion.state(); return { position, seconds, littleGiant, giants }; });
const goTo = (place) => page.evaluate((name) => document.querySelector(`[data-place="${name}"]`).click(), place);
const advance = (seconds) => page.evaluate((lasts) => window.ainaion.advance(lasts), seconds);
const snap = async (name) => {
  const image = await page.evaluate(async (wide, tall, count) => {
    for (let frame = 0; frame < count; frame++) await window.ainaion.capture(wide, tall);
    return window.ainaion.capture(wide, tall);
  }, Number(width), Number(height), Number(frames));
  await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  const { littleGiant } = await state();
  console.log(name, JSON.stringify(littleGiant));
};
const watchPet = async (aside, over, ahead, nearer = 1) => {
  const { littleGiant: { at }, position } = await state();
  const up = normalize(at);
  const line = normalize(sub(position, at));
  const across = normalize(cross(line, up));
  const target = add(at, scale(up, 0.75));
  const eye = add(target, scale(add(scale(across, aside), add(scale(up, over), scale(line, ahead))), nearer));
  await page.evaluate((from, to) => window.ainaion.watchFrom(from, to), eye, target);
};
const unwatch = () => page.evaluate(() => window.ainaion.watchFrom(null));
const walks = async (seconds, keys = ['KeyW']) => {
  for (const key of keys) await page.keyboard.down(key);
  await advance(seconds);
  for (const key of keys) await page.keyboard.up(key);
};
const befriend = () => page.evaluate(() => window.ainaion.befriendLittleGiant());
const SCENES = {
  waits: async () => { await goTo('little-giant'); await advance(1.5); await snap('waits'); },
  close: async () => { await watchPet(2.6, 0.35, 1.6); await advance(1); await snap('close-side'); await watchPet(0.5, 0.3, 2.6); await snap('close-front'); await unwatch(); },
  land: async () => { await befriend(); await goTo('grass'); await advance(2.5); await snap('land'); await watchPet(2.6, 0.5, 2); await snap('land-near'); await unwatch(); },
  runs: async () => { await befriend(); await walks(3); await snap('walks'); await walks(3, ['ShiftLeft', 'KeyW']); await snap('runs'); await watchPet(-3, 0.6, 1); await snap('runs-near'); await unwatch(); },
  crosses: async () => {
    await befriend();
    await goTo('portal');
    const { position } = await state();
    const { portal: { origin, normal, up } } = gardenDoors(WORLD_SEED).reduce((best, door) => (distanceBetween(door.portal.origin, position) < distanceBetween(best.portal.origin, position) ? door : best));
    const facing = rotateAround(scale(normal, -1), up, -CAMERA_TURN);
    await page.evaluate((at, way) => window.ainaion.standAt(at, way), add(origin, scale(normal, 2.6)), facing);
    await advance(1.5);
    await walks(1.7);
    await snap('crosses-1');
    await walks(0.8);
    await snap('crosses-2');
    await walks(1.5);
    await snap('crosses-3');
  },
  beyond: async () => {
    await befriend();
    await page.evaluate(() => window.ainaion.givePortals());
    await goTo('grass');
    await advance(3);
    await openOwnPortal(page);
    await advance(2);
    await faceOwnPortal(page);
    const crossed = async () => page.evaluate(() => window.ainaion.state().isCameraFollowingThrough);
    await page.keyboard.down('KeyW');
    for (let step = 0; step < 60 && !(await crossed()); step++) await advance(0.05);
    await advance(0.6);
    await page.keyboard.up('KeyW');
    await advance(4);
    console.log('the camera is still before the door:', await crossed());
    const { near, far } = await page.evaluate(() => window.ainaion.state().portals.pair);
    const pet = sub((await state()).littleGiant.at, far.origin);
    const [aside, ahead] = [dot(pet, far.right), dot(pet, far.normal)];
    const stands = STANDS_OFF / Math.hypot(aside, ahead);
    const eye = add(near.origin, add(scale(near.right, aside * stands), scale(near.normal, ahead * stands)));
    await page.evaluate((from, to) => window.ainaion.watchFrom(from, to), eye, near.origin);
    await advance(0.1);
    await snap('beyond');
    await unwatch();
  },
  home: async () => {
    await befriend();
    await goTo('giant');
    for (let half = 0; half < 180 && !(await state()).littleGiant.isHome; half++) await advance(0.5);
    await advance(30);
    await goTo('little-giant');
    await advance(0.5);
    await snap('home');
    await advance(1);
    await watchPet(3.4, 0.6, 2.2);
    await snap('home-near');
    await unwatch();
  },
  meets: async () => { await befriend(); await goTo('giant'); await advance(9); await snap('meets'); await watchPet(2.2, 0.2, -2.4); await snap('sings'); await unwatch(); },
};
for (const name of chosen.split(',')) await SCENES[name]();
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
browser.process().kill();
server.closeAllConnections();
server.close();
process.exit(failure ? 1 : 0);
