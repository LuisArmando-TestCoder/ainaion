/** @central Photographs a medusa of the blue gorge making way for the being: he walks straight at the lowest one, and every picture says how far it is from him. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { batsLiveAt } from '../src/app/caves/bat-play.ts';

const [folder = 'dist/cave-medusas', shots = '6', width = '640', height = '360'] = process.argv.slice(2);
const STARTS_AWAY = 6;
const SECONDS_APART = 1;
const EYES_ASIDE = 0.75;
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const failures = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => failures.push(message));
  page.on('console', (message) => message.type() === 'error' && failures.push(message.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => document.body.dataset.state !== 'loading' && (document.body.dataset.state === 'failed' || window.ainaion?.caves()), { timeout: 600000 });
  await mkdir(folder, { recursive: true });
  const { up, across, inward, radius, places } = await page.evaluate(() => window.ainaion.caves());
  const inCave = ([x, y, z]) => scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
  const gorge = places.find(({ chamber }) => chamber !== undefined && batsLiveAt(chamber));
  await page.evaluate(([stand, face]) => { window.ainaion.perchAt(stand, face); window.ainaion.advance(1); }, [inCave(gorge.at), inward]);
  const medusas = await page.evaluate(() => window.ainaion.caves().medusas);
  const isInGorge = ([x, , z]) => Math.hypot(x - gorge.at[0], z - gorge.at[2]) < gorge.long + gorge.radius;
  const which = medusas.map((at, index) => ({ at, index })).filter(({ at }) => isInGorge(at)).reduce((low, each) => (each.at[1] < low.at[1] ? each : low)).index;
  const target = medusas[which];
  const toMiddle = normalize(sub([gorge.at[0], 0, gorge.at[2]], [target[0], 0, target[2]]));
  const [aheadX, aheadZ] = [-toMiddle[0], -toMiddle[2]];
  const [cos, sin] = [Math.cos(EYES_ASIDE), Math.sin(EYES_ASIDE)];
  const face = add(scale(across, aheadX * cos + aheadZ * sin), scale(inward, aheadZ * cos - aheadX * sin));
  await page.evaluate(([stand, facing]) => { window.ainaion.perchAt(stand, facing); window.ainaion.advance(1); }, [inCave(add([target[0], gorge.at[1], target[2]], scale(toMiddle, STARTS_AWAY))), face]);
  await page.keyboard.down('w');
  for (let shot = 0; shot < Number(shots); shot++) {
    const { image, metres } = await page.evaluate(async ({ size, index, seconds }) => {
      const world = window.ainaion;
      world.advance(seconds);
      const { up: top, across: side, inward: deep, radius: from, medusas: hanging } = world.caves();
      const { position } = world.state();
      const along = (axis) => axis.reduce((sum, value, part) => sum + value * position[part], 0);
      const [x, z] = [(along(side) * from) / along(top), (along(deep) * from) / along(top)];
      const away = hanging.map(([atX, , atZ]) => Math.hypot(atX - x, atZ - z));
      return { image: await world.capture(...size), metres: { walkedAt: away[index], nearest: Math.min(...away) } };
    }, { size: [Number(width), Number(height)], index: which, seconds: SECONDS_APART });
    await writeFile(`${folder}/${shot}.png`, Buffer.from(image.split(',')[1], 'base64'));
    console.log(shot, JSON.stringify(metres));
  }
} finally {
  browser.process().kill();
  server.closeAllConnections();
  server.close();
}
failures.forEach((failure) => console.log(`FAIL ${failure}`));
process.exit(failures.length ? 1 : 0);
