import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, normalize, scale } from '../src/engine/math/vec3.ts';

const [folder = 'dist/book', chosen = 'found,taken,carried,behind,opened,turning,turned,stowed,outside,evening', width = '960', height = '540', frames = '4'] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
process.on('uncaughtException', (error) => { console.log(error.message); browser.process().kill(); process.exit(1); });
const page = await browser.newPage();
const failures = [];
page.on('console', (message) => message.text().includes('AudioContext') || failures.push(message.text()));
page.on('pageerror', (error) => failures.push(error.message));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
const broken = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (broken) throw new Error(`${broken} ${failures.join(' ')}`);
await mkdir(folder, { recursive: true });

const { up, across, inward, radius, gallery, farHall } = await page.evaluate(() => window.ainaion.caves());
const inCave = ([x, y, z]) => scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
const state = () => page.evaluate(() => window.ainaion.state().book);
const pass = (seconds) => page.evaluate((spent) => window.ainaion.advance(spent), seconds);
const press = async (key, seconds) => {
  await page.keyboard.press(key);
  await pass(seconds);
};
const walk = async (seconds) => {
  await page.keyboard.down('KeyW');
  await pass(seconds);
  await page.keyboard.up('KeyW');
};
const expect = async (stage) => {
  const book = await state();
  if (book.stage !== stage) failures.push(`the book is ${book.stage} where it should be ${stage}`);
};
const shoot = async (name, from) => {
  if (!chosen.split(',').includes(name)) return;
  await page.evaluate((beside) => {
    const { position } = window.ainaion.state();
    const high = Math.hypot(...position);
    const over = (metres) => position.map((value) => value * (1 + metres / high));
    window.ainaion.watchFrom(beside ? over(1.15).map((value, axis) => value + beside[axis]) : null, over(0.95));
  }, from);
  const image = await page.evaluate(async (shot) => {
    for (let frame = 0; frame < shot.frames; frame++) await window.ainaion.capture(shot.width, shot.height);
    return window.ainaion.capture(shot.width, shot.height);
  }, { width: Number(width), height: Number(height), frames: Number(frames) });
  await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  console.log(name, JSON.stringify(await state()), await page.evaluate(() => document.getElementById('book').dataset.help));
};

await page.evaluate(({ stand, face }) => window.ainaion.perchAt(stand, face), { stand: inCave(add(gallery, [0.6, 0, farHall.to - 6 - 2.4])), face: inward });
await pass(5.6);
await shoot('found');
await press('KeyR', 0.7);
await shoot('taken');
await pass(1.2);
await expect('hand');
await walk(1.1);
await shoot('carried', scale(across, -2.2));
await shoot('behind', add(scale(across, -1.1), scale(inward, -1.9)));
await pass(1);
await press('KeyR', 2);
await expect('reading');
await shoot('opened');
await press('ArrowRight', 0.62);
await shoot('turning');
await pass(0.35);
await shoot('turned');
await pass(1);
await press('ArrowLeft', 2);
await press('KeyR', 1.7);
await press('KeyK', 1.3);
await expect('hip');
await shoot('stowed', scale(across, -1.8));
await page.evaluate((shore) => window.ainaion.standAt(shore), [0.3, 0.6, 0.74]);
await pass(1);
await press('KeyK', 1.2);
await walk(1.5);
await shoot('outside');
await pass(1);
await press('KeyR', 2);
await shoot('evening');
if ((await page.evaluate(() => document.body.dataset.state)) === 'failed') failures.push(await page.evaluate(() => document.getElementById('notice').textContent));
failures.forEach((failure) => console.log(`[failed] ${failure}`));
browser.process().kill();
server.closeAllConnections();
server.close();
process.exit(failures.length ? 1 : 0);
