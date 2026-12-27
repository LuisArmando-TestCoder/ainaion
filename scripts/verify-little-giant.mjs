/** @central Walks the being through portals he opened himself, in the built page, with the little white giant at his heels, and fails if it does not come out of the far side after him. It draws nothing, so it is quick. It first lets the great giants walk away: near one of them the little giant stands still for their song and then goes home with it, and follows nobody through a door. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { GIANT_MEETING } from '../src/engine/life/little-giant/plan.ts';
import { distanceBetween } from '../src/engine/math/vec3.ts';
import { metresAwayFrom } from '../src/engine/world/portal.ts';
import { browserArgs, browserPath } from './browser-path.mjs';
import { faceOwnPortal, openOwnPortal } from './own-portal.mjs';

const KEEPS_ON = 1;
const CLEAR_OF_SONG = GIANT_MEETING.partsBeyond;
const WAIT = 5;
const MOST_WAITS = 24;
const LOOK = 0.1;
const CROSSED = 10;
const BESIDE = 4;
const AT_DOOR = 2;
const TRIES = [
  { name: 'walking in the grass', place: 'grass', keys: ['KeyW'], rests: 2 },
  { name: 'running in the sand', place: 'sand', keys: ['ShiftLeft', 'KeyW'], rests: 2 },
];

const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
const advance = (seconds) => page.evaluate((lasts) => window.ainaion.advance(lasts), seconds);
const state = () => page.evaluate(() => { const { position, littleGiant, portals } = window.ainaion.state(); return { position, pet: littleGiant, pair: portals.pair, ready: portals.ready }; });

const walkThrough = async (keys) => {
  const { start, far } = await faceOwnPortal(page);
  let [before, isThrough, hidden, cameOutAt] = [(await state()).position, false, 0, Infinity];
  for (const key of keys) await page.keyboard.down(key);
  for (let second = 0; second < 6 && !isThrough; second += LOOK) {
    await advance(LOOK);
    const { position } = await state();
    isThrough = distanceBetween(before, position) > CROSSED;
    before = position;
  }
  for (let second = 0; second < 6; second += LOOK) {
    if (second >= KEEPS_ON) for (const key of keys) await page.keyboard.up(key);
    const { pet } = await state();
    hidden += pet.presence < 1 ? LOOK : 0;
    if (cameOutAt === Infinity && distanceBetween(pet.at, start) > CROSSED) cameOutAt = metresAwayFrom(far, pet.at);
    await advance(LOOK);
  }
  return { isThrough, hidden, cameOutAt };
};

const metresToGreatOne = () => page.evaluate(() => Math.min(...window.ainaion.state().giants.map(({ metres }) => metres)));
for (let wait = 0; wait < MOST_WAITS && (await metresToGreatOne()) < CLEAR_OF_SONG; wait++) await advance(WAIT);
await page.evaluate(() => { window.ainaion.befriendLittleGiant(); window.ainaion.givePortals(); });
const failures = [];
const { position: home } = await state();
for (const { name, place, keys, rests } of TRIES) {
  await page.evaluate((at) => window.ainaion.standAt(at), home);
  await page.evaluate((where) => document.querySelector(`[data-place="${where}"]`).click(), place);
  await advance(3);
  await openOwnPortal(page);
  await advance(rests);
  const { isThrough, hidden, cameOutAt } = await walkThrough(keys);
  const { position, pet } = await state();
  const metres = pet.at ? distanceBetween(position, pet.at) : Infinity;
  console.log(`${name}: crossed ${isThrough}, the little one ${metres.toFixed(1)} m from him, out of sight for ${hidden.toFixed(1)} s, first seen beyond ${cameOutAt.toFixed(1)} m from the far door`);
  if (!isThrough) failures.push(`${name}: he did not cross`);
  else if (pet.meeting !== null) failures.push(`${name}: a great giant came near, so it stood still to sing`);
  else if (metres > BESIDE || hidden > 0 || cameOutAt > AT_DOOR) failures.push(`${name}: it did not follow him through`);
}
console.log([...errors, ...failures].join('\n') || 'the little giant follows through his own portals');
browser.process().kill();
server.closeAllConnections();
server.close();
process.exit(errors.length + failures.length ? 1 : 0);
