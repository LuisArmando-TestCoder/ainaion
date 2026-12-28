/** @central Takes close pictures of bare ground that a low sun rakes, where grain shows most: node scripts/shoot-ground.mjs [folder] [kinds] [page]. For each kind of ground it looks for an open slope the sun reaches, waits for that hour and puts the eye a step away from it. The slopes are far from the great temple, whose shader is too big for a software renderer. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, cross, dot, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { biomeAt, buildPlanet, DAY_SECONDS, PLANET, sunDirection, surfaceRadius, SEA_RADIUS, templeOn, WORLD_SEED } from '../src/engine/world/index.ts';
import { gatheredAt, WILD_TURF } from '../src/engine/world/wild-turf.ts';

const [folder = 'ground', kinds = 'sand,snow,rock', page = 'dist/index.html'] = process.argv.slice(2);
const SIZE = { width: 960, height: 544 };
const LOADING_MILLISECONDS = 300000;
const SPOTS = 6000;
const HOURS = 48;
const RAKED = { least: 0.16, most: 0.3, clearMetres: 60 };
const EYE = { up: 0.55, away: 1.3 };
const FRAMES = 6;
const FAR_FROM_TEMPLE = 1.4;

const planet = buildPlanet(WORLD_SEED);
const temple = templeOn(planet);
const groundAt = (direction) => scale(direction, surfaceRadius(planet, direction));

function normalAt(direction) {
  const east = normalize(cross([0, 1, 0], direction));
  const north = cross(direction, east);
  const beside = (way) => groundAt(normalize(add(direction, scale(way, 0.5 / SEA_RADIUS))));
  return normalize(cross(sub(beside(east), beside(scale(east, -1))), sub(beside(north), beside(scale(north, -1)))));
}

function isSunReaching(foot, sun) {
  for (let metres = 2; metres < RAKED.clearMetres; metres += 2) {
    const point = add(foot, scale(sun, metres));
    if (Math.hypot(...point) < surfaceRadius(planet, normalize(point)) + 0.3) return false;
  }
  return true;
}

function rakedSlope(kind) {
  for (let index = 0; index < SPOTS; index++) {
    const height = 1 - (2 * index + 1) / SPOTS;
    const turn = index * 2.399963;
    const ring = Math.sqrt(1 - height ** 2);
    const up = [ring * Math.cos(turn), height, ring * Math.sin(turn)];
    if (Math.acos(dot(up, temple.up)) < FAR_FROM_TEMPLE) continue;
    const foot = groundAt(up);
    const normal = normalAt(up);
    const biome = biomeAt(foot, normal, WORLD_SEED);
    const isBare = Math.hypot(...foot) > SEA_RADIUS + 1 && biome[kind] > 0.97 && gatheredAt(up, WORLD_SEED, PLANET.radius) < WILD_TURF[kind].gathers[0];
    if (!isBare) continue;
    for (let hour = 0; hour < HOURS; hour++) {
      const sun = sunDirection((hour / HOURS) * DAY_SECONDS);
      const facing = dot(normal, sun);
      if (facing > RAKED.least && facing < RAKED.most && dot(up, sun) > 0.12 && isSunReaching(foot, sun)) return { up, foot, normal, seconds: (hour / HOURS) * DAY_SECONDS, sun };
    }
  }
  throw new Error(`No open slope of ${kind} is raked by the sun.`);
}

const slopes = kinds.split(',').map((kind) => ({ kind, ...rakedSlope(kind) }));
await mkdir(folder, { recursive: true });
const html = await readFile(page);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS * 2 });
try {
  const world = await browser.newPage();
  world.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
  await world.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await world.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  for (const { kind, up, foot, normal, seconds, sun } of slopes) {
    const aside = normalize(cross(normal, sun));
    const eye = add(foot, add(scale(normal, EYE.up), scale(aside, EYE.away)));
    const picture = await world.evaluate(async ({ up, seconds, day, foot, eye, size, frames }) => {
      const { ainaion } = window;
      ainaion.standAt(up);
      ainaion.advance(1);
      ainaion.skip((((seconds - ainaion.state().seconds) % day) + day) % day);
      ainaion.watchFrom(eye, foot);
      for (let frame = 0; frame < frames; frame++) {
        ainaion.advance(1 / 60);
        await ainaion.capture(size.width, size.height);
      }
      return ainaion.capture(size.width, size.height);
    }, { up, seconds, day: DAY_SECONDS, foot, eye, size: SIZE, frames: FRAMES });
    await writeFile(`${folder}/${kind}.png`, Buffer.from(picture.split(',')[1], 'base64'));
    console.log(`${kind}: the sun meets the slope at ${dot(normal, sun).toFixed(2)}, ${process.uptime().toFixed(0)} s in`);
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
