import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { cross, dot, normalize, scale, add } from '../src/engine/math/vec3.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';

const SIDE_ANGLE = -0.75;
const SCENES = {
  valley: { place: 'evening', sun: 0.1 },
  lookout: { place: 'evening', sun: 0.1, zoom: 9, pitch: 0.35 },
  sunset: { place: 'evening', sun: 0.03 },
  afterglow: { place: 'evening', sun: -0.03 },
  across: { place: 'evening', sun: 0.1, turn: 1.5, zoom: 9, pitch: 0.25 },
  behind: { place: 'evening', sun: 0.1, turn: 3.14 },
  meadow: { place: 'grass', sun: 0.1 },
  wood: { place: 'wood', sun: 0.1 },
  low: { place: 'grass', sun: 0.03 },
  after: { place: 'grass', sun: -0.05 },
  mountain: { place: 'mountain', sun: 0.1, turn: 2.6 },
  shadows: { place: 'grass', sun: 0.1, turn: 1.5, zoom: 12, pitch: 0.5 },
  above: { place: 'grass', sun: 0.08, zoom: 60, pitch: 0.35 },
  sand: { place: 'sand', sun: 0.08 },
  canyon: { place: 'canyon', sun: 0.1 },
  snow: { place: 'snow', sun: 0.08 },
  water: { place: 'water', sun: 0.06 },
  garden: { place: 'garden', sun: 0.1 },
  menu0: { place: 'evening', asIs: true, later: 0 },
  menu1: { place: 'evening', asIs: true, later: 300 },
  menu2: { place: 'evening', asIs: true, later: 600 },
  menu3: { place: 'evening', asIs: true, later: 900 },
  noon: { place: 'grass', sun: 0.8 },
};

const [folder = 'shots', chosen = Object.keys(SCENES).join(','), page_ = 'dist/index.html', widthArg = '1280', heightArg = '720'] = process.argv.slice(2);

function secondsAtSun(up, now, height) {
  const heightAt = (seconds) => dot(up, sunDirection(seconds));
  for (let ahead = 0; ahead < DAY_SECONDS; ahead += 1) {
    const isSetting = heightAt(now + ahead + 1) < heightAt(now + ahead);
    if (isSetting && heightAt(now + ahead) >= height && heightAt(now + ahead + 1) < height) return ahead;
  }
  return 0;
}

const spots = JSON.parse(await readFile('shots/spots.json', 'utf8').catch(() => '{}'));
const html = await readFile(page_);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
page.on('console', (message) => message.text().includes('AudioContext') || console.log(`[console] ${message.text()}`));
page.on('pageerror', (error) => console.log(`[pageerror] ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await mkdir(folder, { recursive: true });
for (const name of chosen.split(',')) {
  const { place, sun = 0, turn = 0, zoom = 3, pitch = 0, asIs = false, later = 0 } = SCENES[name];
  const up = normalize((!asIs && spots[name]) || (await page.evaluate((at, later) => {
    window.ainaion.skip(later);
    window.ainaion.advance(0.5);
    document.querySelector(`[data-place="${at}"]`).click();
    window.ainaion.advance(0.2);
    return window.ainaion.state().position;
  }, place, later)));
  spots[name] = up;
  const { seconds } = await page.evaluate(() => window.ainaion.state());
  const wait = secondsAtSun(up, seconds, sun);
  const toSun = sunDirection(seconds + wait);
  const level = normalize(add(toSun, scale(up, -dot(up, toSun))));
  const facing = add(scale(level, Math.cos(turn)), scale(cross(up, level), Math.sin(turn)));
  const image = await page.evaluate(async (shot) => {
    if (!shot.asIs) {
      window.ainaion.skip(shot.wait);
      window.ainaion.standAt(shot.up, shot.facing);
    }
    window.ainaion.advance(1);
    if (!shot.asIs) window.ainaion.setView(shot.zoom, -shot.side, shot.pitch);
    for (let frame = 0; frame < 24; frame++) await window.ainaion.capture(shot.width, shot.height);
    return window.ainaion.capture(shot.width, shot.height);
  }, { asIs, wait, up, facing, zoom, pitch, side: SIDE_ANGLE, width: Number(widthArg), height: Number(heightArg) });
  await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  console.log(name, 'sun at', dot(up, toSun).toFixed(3));
}
if (process.env.KEEP) await writeFile('shots/spots.json', JSON.stringify(spots));
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
browser.process().kill();
server.closeAllConnections();
server.close();
process.exit(failure ? 1 : 0);
