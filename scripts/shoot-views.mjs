/** @central Takes the views of the planet that hang in the white rooms as concept art: node scripts/shoot-views.mjs [folder] [names] [longest side]. Each shot is a place of the menu or a creature, an hour of the day and a turn of the camera. The gallery's own come from GALLERY_VIEWS, so they can all be taken again when the world has changed. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { dot, normalize } from '../src/engine/math/vec3.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';
import { GALLERY_VIEWS } from './gallery-views.mjs';

const [folder = 'src/app/gallery/views', chosen = '', longest = '560'] = process.argv.slice(2);
const names = chosen ? chosen.split(',') : Object.keys(GALLERY_VIEWS);
const SHAPES = { tall: [0.8, 1], wide: [1, 0.675], square: [1, 1] };
const FRAMES = 14;
const LOADING_MILLISECONDS = 300000;

const server = createServer(async (_, response) => response.setHeader('content-type', 'text/html').end(await readFile('dist/index.html')));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => console.log(message));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  await mkdir(folder, { recursive: true });
  for (const name of names) {
    const { shape, sun, ...view } = GALLERY_VIEWS[name];
    const [width, height] = SHAPES[shape].map((share) => Math.round((share * Number(longest)) / 8) * 8);
    await page.evaluate(({ place, chamber, past, newt }) => {
      window.ainaion.watchFrom(null);
      if (chamber !== undefined) {
        const { places, up, across, inward, radius } = window.ainaion.caves();
        const { at } = places.find((each) => each.chamber === chamber);
        const placeOf = (aside, high, onward) => {
          const spot = up.map((part, axis) => part * radius + across[axis] * (at[0] + aside) + inward[axis] * (at[2] + onward));
          return spot.map((part) => (part / Math.hypot(...spot)) * (radius + at[1] + high));
        };
        window.ainaion.perchAt(placeOf(0, 0, 0), inward);
        window.ainaion.watchFrom(placeOf(...past.map((metres) => metres * 0.3)), placeOf(...past));
      }
      for (const each of place ? [place].flat() : []) {
        document.querySelector(`#menu [data-place="${each}"]`).click();
        window.ainaion.advance(3);
      }
      window.ainaion.advance(0.5);
      if (newt !== undefined) {
        const { newts, up, across, inward, radius } = window.ainaion.caves();
        const at = ([x, y, z]) => {
          const spot = up.map((part, axis) => part * radius + across[axis] * x + inward[axis] * z);
          return spot.map((part) => (part / Math.hypot(...spot)) * (radius + y));
        };
        const [x, y, z] = newts[newt];
        window.ainaion.perchAt(at([x + 2.5, y, z + 2.5]), inward);
        window.ainaion.watchFrom(at([x + 0.75, y + 0.45, z + 0.6]), at([x, y, z]));
      }
    }, view);
    let wait = 0;
    if (sun !== undefined) {
      const { position, seconds } = await page.evaluate(() => window.ainaion.state());
      const up = normalize(position);
      const isTime = (at) => dot(up, sunDirection(at)) >= sun && dot(up, sunDirection(at + 1)) < sun;
      while (wait < DAY_SECONDS && !isTime(seconds + wait)) wait++;
    }
    const taken = await page.evaluate(async ({ view, wait, width, height, frames }) => {
      const world = window.ainaion;
      world.skip(wait);
      world.advance(view.settles ?? 1.5);
      if (view.watch) world[view.watch[0]](...view.watch.slice(1));
      else if (view.turned) world.setView(...view.turned);
      for (let frame = 0; frame < frames; frame++) await world.capture(width, height);
      const shown = new Image();
      shown.src = await world.capture(width, height);
      await shown.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      canvas.getContext('2d').drawImage(shown, 0, 0);
      return canvas.toDataURL('image/webp', 0.72);
    }, { view, wait, width, height, frames: FRAMES });
    const bytes = Buffer.from(taken.split(',')[1], 'base64');
    await writeFile(`${folder}/${name}.webp`, bytes);
    console.log(name, `${width}x${height}`, `${(bytes.length / 1024).toFixed(0)} KB`);
  }
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
