/** @central Pictures of the white rooms: node scripts/shoot-gallery.mjs folder x,z,turn[,zoom,orbit,pitch] | work12 | fromX,Y,Z,X,Y,Z ... Metres run from the middle of the way in, x across and z inward; turn is in degrees away from inward. `work12` stands before one work, and `from` looks from one point to another. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { planGallery } from '../src/engine/world/cave/gallery-plan.ts';
import { add, normalize, scale } from '../src/engine/math/vec3.ts';

const [folder, ...spots] = process.argv.slice(2);
const SIZE = { width: 960, height: 540 };
const FRAMES = 60;
const LOADING_MILLISECONDS = 300000;
const server = createServer(async (_, response) => response.setHeader('content-type', 'text/html').end(await readFile('dist/index.html')));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => console.log(message));
  page.on('console', (message) => message.type() === 'error' && console.log(message.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  await mkdir(folder, { recursive: true });
  const { up, across, inward, radius, gallery } = await page.evaluate(() => window.ainaion.caves());
  const localOf = ([x, y, z]) => scale(normalize(add(scale(up, radius), add(scale(across, gallery[0] + x), scale(inward, gallery[2] + z)))), radius + gallery[1] + y);
  const pictureOf = (eye, target) => page.evaluate(async ({ eye, target, width, height, frames }) => {
    const world = window.ainaion;
    world.perchAt(target, eye.map((part, axis) => part - target[axis]));
    world.watchFrom(eye, target);
    for (let frame = 0; frame < frames; frame++) await world.capture(width, height);
    const image = await world.capture(width, height);
    world.watchFrom(null);
    return image;
  }, { eye, target, ...SIZE, frames: FRAMES });
  for (const [index, spot] of spots.entries()) {
    if (spot.startsWith('work') || spot.startsWith('from')) {
      const numbers = spot.slice(4).split(',').map(Number);
      const { at, facing } = spot.startsWith('work') ? planGallery().slots[numbers[0]] : { at: numbers.slice(3), facing: undefined };
      const eye = facing ? [at[0] + facing[0] * 1.9, at[1], at[2] + facing[1] * 1.9] : numbers.slice(0, 3);
      await writeFile(`${folder}/${index}.png`, Buffer.from((await pictureOf(localOf(eye), localOf(at))).split(',')[1], 'base64'));
      continue;
    }
    const [x, z, degrees, ...view] = spot.split(',').map(Number);
    const turn = (degrees * Math.PI) / 180;
    const stand = scale(normalize(add(scale(up, radius), add(scale(across, gallery[0] + x), scale(inward, gallery[2] + z)))), radius + gallery[1]);
    const facing = add(scale(across, Math.sin(turn)), scale(inward, Math.cos(turn)));
    const { image, triangles } = await page.evaluate(async ({ stand, facing, view, width, height, frames }) => {
      const world = window.ainaion;
      world.perchAt(stand, facing);
      world.advance(0.6);
      if (view.length) world.setView(...view);
      for (let frame = 0; frame < frames; frame++) await world.capture(width, height);
      return { image: await world.capture(width, height), triangles: world.state().triangles };
    }, { stand, facing, view, ...SIZE, frames: FRAMES });
    await writeFile(`${folder}/${index}.png`, Buffer.from(image.split(',')[1], 'base64'));
    console.log(spot, triangles);
  }
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
