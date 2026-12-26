/** @central Photographs the meadow at eye height: node scripts/shoot-meadow.mjs [folder] [hours] [views] [page]. The views stand in the meadow of the menu, at the height of a person's eyes, close to the ground, against the sun and high above it. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { paintTemplePlainly } from './plain-temple.mjs';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, cross, dot, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { biomeAt, buildPlanet, sunDirection, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { FLOWER_DRIFTS } from '../src/engine/world/flora.ts';
import { gradientNoise3 } from '../src/engine/world/noise.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const VIEWS = {
  drift: { up: 1.35, back: 6, side: 1.2, looksUp: 0.3, ahead: 1, isInDrift: true },
  eyes: { up: 1.6, back: 5, side: 1.5, looksUp: 0.7, ahead: 9 },
  spray: { up: 0.7, back: 2, side: 1.8, looksUp: 0.35, ahead: 2, isInDrift: true },
  low: { up: 0.75, back: 2.5, side: 2.5, looksUp: 0.45, ahead: 6 },
  sunward: { up: 1.3, back: 5, side: 0, looksUp: 0.9, ahead: 9, isSunward: true },
  above: { up: 9, back: 14, side: 0, looksUp: 0, ahead: 8 },
};
const [folder = 'meadow', hours = 'noon', views = Object.keys(VIEWS).join(','), page = 'dist/index.html'] = process.argv.slice(2);
const SIZE = { width: 800, height: 450 };
const LOADING_MILLISECONDS = 300000;
const FRAMES = 3;
const SPOTS = 600;
const SEARCH = { least: 22, most: 45 };

const planet = buildPlanet(WORLD_SEED);
const groundAt = (point) => scale(normalize(point), surfaceRadius(planet, normalize(point)));
const levelled = (way, up) => normalize(sub(way, scale(up, dot(way, up))));

function standpoint(being, facing, sun, { up: high, back, side, looksUp, ahead, isSunward, turned = 0 }) {
  const up = normalize(being);
  const straight = levelled(isSunward ? sun : facing, up);
  const forward = add(scale(straight, Math.cos(turned)), scale(cross(straight, up), Math.sin(turned)));
  const aside = cross(forward, up);
  const spot = (along, across, above) => {
    const foot = groundAt(add(being, add(scale(forward, along), scale(aside, across))));
    return add(foot, scale(normalize(foot), above));
  };
  return { eye: spot(-back, side, high), target: spot(ahead, side, looksUp) };
}

function driftNear(being) {
  const up = normalize(being);
  const east = normalize(cross([0, 1, 0], up));
  const north = cross(up, east);
  const spots = Array.from({ length: SPOTS }, (_, index) => {
    const reach = SEARCH.least + (SEARCH.most - SEARCH.least) * (index / SPOTS);
    const turn = index * 2.399963;
    return groundAt(add(being, add(scale(east, reach * Math.cos(turn)), scale(north, reach * Math.sin(turn)))));
  });
  const gathered = (spot) => gradientNoise3(...scale(normalize(spot), PLANET.radius / FLOWER_DRIFTS.metres), WORLD_SEED + 62) * biomeAt(spot, normalize(spot), WORLD_SEED).meadow;
  return spots.reduce((best, spot) => (gathered(spot) > gathered(best) ? spot : best));
}

await mkdir(folder, { recursive: true });
const html = await readFile(page);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS * 2 });
try {
  const world = await browser.newPage();
  world.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
  world.on('console', (message) => message.type() === 'error' && console.log(`[console] ${message.text()}`));
  await world.evaluateOnNewDocument(paintTemplePlainly);
  await world.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await world.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  for (const hour of hours.split(',')) {
    const { position, seconds } = await world.evaluate((chosen) => {
      document.querySelector('[data-place="grass"]:not([data-hour])').click();
      window.ainaion.advance(1);
      document.querySelector(`[data-hour="${chosen}"]:not([data-place])`).click();
      window.ainaion.advance(1);
      return window.ainaion.state();
    }, hour);
    const sun = sunDirection(seconds);
    console.log(hour + ' at ' + JSON.stringify(position) + ', ' + seconds + ' s');
    for (const view of views.split(',')) {
      const stand = VIEWS[view].isInDrift ? driftNear(position) : position;
      const { eye, target } = standpoint(stand, sun, sun, VIEWS[view]);
      const picture = await world.evaluate(async ({ stand, from, toward, size, frames }) => {
        window.ainaion.standAt(stand);
        window.ainaion.advance(1);
        window.ainaion.watchFrom(from, toward);
        for (let frame = 0; frame < frames; frame++) {
          window.ainaion.advance(1 / 60);
          await window.ainaion.capture(size.width, size.height);
        }
        return window.ainaion.capture(size.width, size.height);
      }, { stand: normalize(stand), from: eye, toward: target, size: SIZE, frames: FRAMES });
      await writeFile(`${folder}/${hour}-${view}.png`, Buffer.from(picture.split(',')[1], 'base64'));
      console.log(`${hour} ${view}, ${process.uptime().toFixed(0)} s in`);
    }
  }
  const failure = await world.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
  if (failure) throw new Error(failure);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
