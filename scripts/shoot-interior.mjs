/** @central Plays the boarding of the great ship from a list of small orders and takes a picture wherever one is asked for: `down:KeyW`, `up:KeyW`, `press:KeyE`, `go:2`, `shot:name`, `time:name`, `eyes:on`, `drag:120,0`, `watch:x,y,z,x,y,z`, `find:name` for the ship as the being would see it, `drawn:label` for how often a picture draws it, `state`. */
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';

const [folder = 'shots', orders = 'go:1 shot:parked', hour = 'noon', width = '1280', height = '720'] = process.argv.slice(2);
const html = await readFile(process.env.PAGE ?? 'dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => message.text().includes('AudioContext') || console.log(`[console] ${message.text().slice(0, 1500)}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await mkdir(folder, { recursive: true });
await page.evaluate((hour) => {
  window.ainaion.advance(0.5);
  document.querySelector('[data-place="great-ship"]').click();
  document.querySelector(`[data-hour="${hour}"]:not([data-place])`).click();
  window.ainaion.advance(0.5);
}, hour);
const keys = (code, isDown) => page.evaluate((code, isDown) => window.dispatchEvent(new KeyboardEvent(isDown ? 'keydown' : 'keyup', { code, bubbles: true })), code, isDown);
const advance = (seconds) => page.evaluate((seconds) => {
  for (let gone = 0; gone < seconds - 1e-6; gone += 0.1) window.ainaion.advance(Math.min(0.1, seconds - gone));
}, seconds);
const DO = {
  down: (code) => keys(code, true),
  up: (code) => keys(code, false),
  press: async (code) => {
    await keys(code, true);
    await advance(0.05);
    await keys(code, false);
    await advance(0.05);
  },
  go: (seconds) => advance(Number(seconds)),
  eyes: (isOn) => page.evaluate((isOn) => {
    const button = document.querySelector('[data-cheat="eyes"]');
    if ((button.getAttribute('aria-pressed') === 'true') !== isOn) button.click();
  }, isOn === 'on'),
  place: (name) => page.evaluate((name) => document.querySelector(`[data-place="${name}"]`).click(), name),
  drag: (by) => page.evaluate(([x, y]) => {
    const canvas = document.querySelector('canvas');
    canvas.setPointerCapture = () => undefined;
    const send = (type, clientX, clientY) => canvas.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId: 1, bubbles: true }));
    send('pointerdown', 400, 300);
    send('pointermove', 400 + x, 300 + y);
    window.ainaion.advance(0.02);
    send('pointerup', 400 + x, 300 + y);
  }, by.split(',').map(Number)),
  watch: (numbers) => page.evaluate((all) => window.ainaion.watchGreatShip(all.length ? all.slice(0, 3) : null, all.slice(3)), numbers === 'off' ? [] : numbers.split(',').map(Number)),
  find: async (name) => {
    await page.evaluate(() => {
      const { position, adventure: { at } } = window.ainaion.state();
      const far = Math.hypot(...position);
      window.ainaion.watchFrom(position.map((value) => value * (1 + 2.2 / far)), at);
      window.ainaion.advance(0.05);
    });
    await DO.shot(name);
    await page.evaluate(() => window.ainaion.watchFrom(null));
  },
  drawn: async (label) => {
    const count = await page.evaluate(async (label) => {
      const passes = GPURenderPassEncoder.prototype;
      const { setPipeline, draw } = passes;
      const [pipelines, seen] = [new WeakMap(), { draws: 0, all: 0 }];
      passes.setPipeline = function (pipeline) {
        pipelines.set(this, pipeline.label);
        return setPipeline.call(this, pipeline);
      };
      passes.draw = function (...what) {
        seen.all += 1;
        if (pipelines.get(this)?.startsWith(label)) seen.draws += 1;
        return draw.apply(this, what);
      };
      await window.ainaion.capture(640, 360);
      Object.assign(passes, { setPipeline, draw });
      return seen;
    }, label.replace('-', ' '));
    console.log(`${label}: ${count.draws} of ${count.all} plain draws in one picture`);
  },
  state: async () => console.log(await page.evaluate(() => JSON.stringify({ ...window.ainaion.state().adventure.inside, mode: window.ainaion.state().adventure.mode, company: window.ainaion.state().adventure.company, triangles: window.ainaion.state().triangles, height: Math.round(window.ainaion.state().adventure.height), words: document.getElementById('journey')?.textContent }))),
  time: async (name) => {
    const [frame, inside] = await page.evaluate(async (width, height) => {
      window.ainaion.timeParts(true);
      const frames = [];
      for (let frame = 0; frame < 24; frame++) {
        await window.ainaion.capture(width, height);
        const costs = window.ainaion.partCosts();
        if (frame > 5) frames.push([Object.values(costs).reduce((sum, cost) => sum + cost, 0), costs['ship interior'] ?? 0]);
      }
      return frames.sort(([one], [other]) => one - other)[Math.floor(frames.length / 4)];
    }, Number(width), Number(height));
    console.log(`${name}: ${frame.toFixed(1)} ms of the card a frame, of it ${inside.toFixed(2)} for the inside of the ship`);
  },
  shot: async (name) => {
    const image = await page.evaluate(async (width, height) => {
      for (let frame = 0; frame < 6; frame++) await window.ainaion.capture(width, height);
      return window.ainaion.capture(width, height);
    }, Number(width), Number(height));
    await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  },
};
for (const order of orders.trim().split(/\s+/)) {
  const [verb, ...rest] = order.split(':');
  await DO[verb](rest.join(':'));
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
browser.process().kill();
server.closeAllConnections();
server.close();
process.exit(failure ? 1 : 0);
