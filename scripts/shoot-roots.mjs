/** @central Pictures of the land of stone roots and of the rift that leads there, taken from the built page. */
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, dot, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { planRoots } from '../src/engine/world/index.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';
const [folder, chosen, width = '960', height = '540', frames = '6'] = process.argv.slice(2);
const html = await readFile('dist/index.html');
const server = createServer((_, r) => r.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 300000 });
const quit = (code) => { browser.process().kill(); process.exit(code); };
process.on('uncaughtException', (e) => { console.log(e.stack); quit(1); });
process.on('unhandledRejection', (e) => { console.log(e?.stack ?? e); quit(1); });
const page = await browser.newPage();
page.on('console', (m) => m.text().includes('AudioContext') || console.log(`[console] ${m.text()}`));
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 240000 });
const broken = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (broken) { console.log(broken); quit(1); }
await mkdir(folder, { recursive: true });
const { up, across, inward, radius, foot } = await page.evaluate(async () => { const r = window.ainaion.roots(); await r.open(); return { ...r, open: 0 }; });
const inRoots = ([x, y, z]) => scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
const onLand = ([x, y, z]) => add(foot, add(scale(across, x), add(scale(up, y), scale(inward, z))));
const { way } = planRoots();
const along = (share) => { const i = Math.floor(share * (way.points.length - 2)); return [way.points[i].at, way.points[i + 1].at]; };
const sceneOf = (name) => {
  const [, kind, n] = /^([a-z]+?)(\d*)$/.exec(name);
  if (kind === 'entry') return { stand: [0, 0.5, 3], face: [0, 0, 1] };
  if (kind === 'way') { const [a, b] = along(Number(n) / 100); return { stand: add(a, [0, 4, 0]), face: sub(b, a) }; }
  if (kind === 'free') { const [a, b] = along(Number(n) / 100); return { stand: add(a, [0, 4, 0]), face: sub(b, a), eye: inRoots(add(a, [0, 9, 0])), target: inRoots(add(add(a, [0, 6, 0]), sub(b, a))) }; }
  if (kind === 'macro') return { stand: [0, 0.5, 3], face: [0, 0, 1], eye: inRoots([95, 25, 60]), target: inRoots([0, -40, 118]) };
  if (kind === 'hall') return { stand: [0, -140, 250], face: [0, 0, 1] };
  if (kind === 'land') return { eye: onLand([6, 4, -24]), target: onLand([0, 5, 0]), land: true };
  throw new Error(name);
};
for (const name of chosen.split(',')) {
  const s = sceneOf(name);
  const now = await page.evaluate(() => window.ainaion.state().seconds);
  let wait = 0; const h = (t) => dot(up, sunDirection(t));
  while (wait < DAY_SECONDS && !(h(now + wait) >= 0.5)) wait += 1;
  const placed = { stand: s.stand && inRoots(s.stand), face: s.face && add(scale(across, s.face[0]), scale(inward, s.face[2])), eye: s.eye, target: s.target, wait };
  const image = await page.evaluate(async (shot) => {
    const w = window.ainaion; w.watchFrom(null); w.skip(shot.wait);
    if (shot.stand) w.perchAt(shot.stand, shot.face); else w.standAt(shot.target);
    w.advance(1.5);
    if (shot.eye) w.watchFrom(shot.eye, shot.target);
    for (let i = 0; i < shot.frames; i++) await w.capture(shot.width, shot.height);
    return w.capture(shot.width, shot.height);
  }, { ...placed, frames: Number(frames), width: Number(width), height: Number(height) });
  await writeFile(`${folder}/${name}.png`, Buffer.from(image.split(',')[1], 'base64'));
  const { position } = await page.evaluate(() => window.ainaion.state());
  console.log(name, s.stand ? `y ${(Math.hypot(...position) - radius).toFixed(2)}` : '');
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) console.log(`[failed] ${failure}`);
quit(failure ? 1 : 0);
