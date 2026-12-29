import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, dot, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { BOOK, FAR_HALL, planCave, shapeCave, writeOnDome, writeStory, writeUpTower } from '../src/engine/world/index.ts';
import { ROW_FLOATS } from '../src/engine/mesh/crystal/crystal-field.ts';
import { loadCavePatiently } from '../src/engine/mesh/cave/cave-load.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';

const [folder = 'shots', chosen = 'cliff,room0,room4,rooms', width = '960', height = '540', frames = '8'] = process.argv.slice(2);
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
const broken = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (broken) throw new Error(broken);
await mkdir(folder, { recursive: true });
const caves = await page.evaluate(() => window.ainaion.caves());
const { foot, up, across, inward, radius, places, way, gallery } = caves;
const inCave = ([x, y, z]) => scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
const onLand = ([x, y, z]) => add(foot, add(scale(across, x), add(scale(up, y), scale(inward, z))));
const underBook = add(gallery, [0, 0, FAR_HALL.to - BOOK.fromWall]);
const chamber = (index) => places.find((place) => place.chamber === index);
const nooks = places.filter((place) => place.nook !== undefined);
const nearWay = (at) => way.reduce((best, point, index) => (Math.hypot(point[0] - at[0], point[2] - at[2]) < Math.hypot(way[best][0] - at[0], way[best][2] - at[2]) ? index : best), 0);
const toward = (from, to) => { const line = sub(to, from); return normalize([line[0], 0, line[2]]); };
const inRoom = (index, share) => {
  const { at, long, radius: wide, along } = chamber(index);
  const middle = at.map((value, axis) => value + (axis === 1 ? 0 : along[axis / 2] * share * (long + wide * 0.75)));
  const step = nearWay(middle);
  const ahead = way[Math.min(way.length - 1, step + 2)];
  return { stand: way[step], face: toward(way[step], ahead) };
};
const alongWay = (share) => { const step = Math.floor(share * (way.length - 2)); return { stand: way[step], face: toward(way[step], way[step + 1]) }; };
const runs = Object.values(Object.groupBy([writeUpTower, writeOnDome, writeStory].flatMap((write) => write(shapeCave(planCave()))), ({ message }) => message));
const words = (index) => {
  const middle = runs[index].reduce((most, sign) => add(most, scale(sign.at, 1 / runs[index].length)), [0, 0, 0]);
  const room = places.filter((place) => place.chamber !== undefined).reduce((best, place) => (Math.hypot(place.at[0] - middle[0], place.at[2] - middle[2]) < Math.hypot(best.at[0] - middle[0], best.at[2] - middle[2]) ? place : best));
  return { stand: add(room.at, scale([room.along[0], 0, room.along[1]], -room.long * 0.95)), face: toward(room.at, middle), eye: inCave(add(add(room.at, [0, 2.2, 0]), scale(toward(middle, room.at), room.radius * 0.6))), target: inCave(middle) };
};
const largestCrystals = () => {
  const work = loadCavePatiently();
  for (;;) {
    const { done, value } = work.next();
    if (done) return value.crystals.runs.map(({ middle, reach, first }) => ({ middle, reach, along: [...value.crystals.rows.slice(first * ROW_FLOATS + 4, first * ROW_FLOATS + 7)] })).sort((one, other) => other.reach - one.reach);
  }
};
const crystals = /crystal/.test(chosen) ? largestCrystals() : [];
const sceneOf = (name) => {
  const [, kind, number] = /^([a-z]+?)(\d*)$/.exec(name);
  const index = Number(number || 0);
  if (kind === 'cliff') return { eye: onLand([9 - index * 7, 3.2, -17 + index * 2]), target: onLand([0, 2.4, 0]), day: true };
  if (kind === 'afar') return { eye: onLand([5, 3.5, -22]), target: onLand([0, 2, 0]), day: true };
  if (kind === 'out') return { stand: [0, 0, 9], face: [0, 0, -1], day: true };
  if (kind === 'room') return inRoom(index, -1);
  if (kind === 'mid') return inRoom(index, 0);
  if (kind === 'far') return inRoom(index, 0.6);
  if (kind === 'back') { const { stand, face } = inRoom(index, 0.5); return { stand, face: scale(face, -1) }; }
  if (kind === 'wide' || kind === 'roof') {
    const [{ stand, face }, { at }] = [inRoom(index, kind === 'wide' ? -0.35 : -0.6), chamber(index)];
    const eye = inRoom(index, -0.85).stand;
    return { stand, face, eye: inCave(add(eye, [0, 2.4, 0])), target: inCave(add(at, [0, kind === 'wide' ? 3.2 : 12 + index * 6, 0])) };
  }
  if (kind === 'nook') { const nook = nooks[index]; const from = way[Math.max(0, nearWay(nook.at) - 3)]; return { stand: from, face: toward(from, nook.heart) }; }
  if (kind === 'crystal') {
    const { middle, reach, along } = crystals[index];
    const eye = add(middle, add(scale(along, reach * 2.1), [along[2] * reach, reach * 0.5, -along[0] * reach]));
    return { stand: way[nearWay(middle)], face: toward(way[nearWay(middle)], middle), eye: inCave(eye), target: inCave(middle) };
  }
  if (kind === 'way') return alongWay(index / 100);
  if (kind === 'sill') {
    const dome = chamber(5);
    const beyond = (at) => Math.hypot(at[0] - dome.at[0], at[2] - dome.at[2]) - dome.radius;
    const doors = way.filter((at) => Math.abs(beyond(at) - (index > 1 ? -2.5 : 2.6)) < 2.4);
    const stand = index % 2 ? doors.at(-1) : doors[0];
    return { stand, face: scale(toward(stand, dome.at), index > 1 ? -1 : 1) };
  }
  if (kind === 'shut') { const at = underBook; return { stand: add(at, [0, 0, -9.5]), face: [0, 0, 1], eye: inCave(add(at, [Math.sin(index) * 1.3, 1.6, Math.cos(index) * 1.3])), target: inCave(add(at, [0, 1.3, 0])), settle: 0.2 }; }
  if (kind === 'leaf') { const at = underBook; return { stand: add(at, [0, 0, 1.7]), face: [0, 0, -1], eye: inCave(add(at, [0.75, 1.9, 0.95])), target: inCave(add(at, [0, 1.3, 0])), settle: 1.3 + index / 10 }; }
  if (kind === 'book') { const at = underBook; const angle = index; return { stand: add(at, [Math.sin(angle) * 1.7, 0, Math.cos(angle) * 1.7]), face: [-Math.sin(angle), 0, -Math.cos(angle)], eye: inCave(add(at, [Math.sin(angle) * 1.25, 1.95, Math.cos(angle) * 1.25])), target: inCave(add(at, [0, 1.3, 0])), settle: 6 }; }
  if (kind === 'words') return words(index);
  if (kind === 'hall') return { stand: sub(gallery, [0, 0, 16 - index]), face: [0, 0, 1] };
  if (kind === 'art') return { stand: add(gallery, [0, 0, 2 + index]), face: [0, 0, 1] };
  throw new Error(name);
};
for (const name of chosen.split(',')) {
  const scene = sceneOf(name);
  const now = await page.evaluate(() => window.ainaion.state().seconds);
  let wait = 0;
  const heightAt = (seconds) => dot(up, sunDirection(seconds));
  if (scene.day) while (wait < DAY_SECONDS && !(heightAt(now + wait) >= 0.5 && heightAt(now + wait + 1) < 0.5)) wait += 1;
  const placed = {
    stand: scene.stand && inCave(scene.stand),
    face: scene.face && add(scale(across, scene.face[0]), scale(inward, scene.face[2])),
    settle: scene.settle ?? 1.2, eye: scene.eye, target: scene.target, wait,
  };
  const image = await page.evaluate(async (shot) => {
    const world = window.ainaion;
    world.watchFrom(null);
    world.skip(shot.wait);
    if (shot.stand) world.perchAt(shot.stand, shot.face);
    else world.standAt(shot.target);
    world.advance(shot.settle);
    if (shot.eye) world.watchFrom(shot.eye, shot.target);
    for (let frame = 0; frame < shot.frames; frame++) await world.capture(shot.width, shot.height);
    return world.capture(shot.width, shot.height);
  }, { ...placed, frames: Number(frames), width: Number(width), height: Number(height) });
  await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  const { position } = await page.evaluate(() => window.ainaion.state());
  console.log(name, 'height', Math.hypot(...position).toFixed(2), placed.stand ? `wanted ${Math.hypot(...placed.stand).toFixed(2)}` : '');
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
browser.process().kill();
server.closeAllConnections();
server.close();
process.exit(failure ? 1 : 0);
