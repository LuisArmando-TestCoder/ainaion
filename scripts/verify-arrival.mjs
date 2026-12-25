/** @central Begins the world in every way a visitor may, with real keys and mouse: any of the four keys, tapped or held, early or late, with the camera turned anywhere. Each time looking alone must start nothing, the first key must start everything, no key may move the being until the first door is gone, it must be led through that door from its own side to the place of the whales, and be free at that moment. From the crossing on every single frame is followed: the camera goes through once, never back, and never jumps: node scripts/verify-arrival.mjs [page] [one way or all] [folder for pictures]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [pagePath = 'dist/index.html', only = 'all', folder] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const DRAG_RADIANS_PER_PIXEL = 0.005;
const WHALES_AT = [0.9674, 0.0827, -0.2395];
const NEAR = 0.1;
const TOGETHER = 2;
const LOOKS_ONLY = 4;
const CROSSES_BY = 26;
const GONE_BY = 5;
const BETWEEN = 0.25;
const CLEAR_OF_BACK = 0.13;
const FRAMES = 60;
const GLANCES_AFTER = 0.5;
const MOST_TURN = 0.12;
const DRIFTS = 0.1;
const WALKS_AT_LEAST = 0.8;
const WAYS = [
  { name: 'taps W', key: 'KeyW', looks: 0 },
  { name: 'taps S looking back', key: 'KeyS', looks: 2.8 },
  { name: 'holds A looking left', key: 'KeyA', looks: 1.4, holds: true },
  { name: 'holds D looking right', key: 'KeyD', looks: -1.4, holds: true, glances: 2.2 },
  { name: 'taps W while it walks in', key: 'KeyW', isEarly: true, glances: -2.2 },
];
const html = await readFile(pagePath);
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
if (folder) await mkdir(folder, { recursive: true });

async function goThrough(browser, { name, key, looks, holds, isEarly, glances = 0 }) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen=opening`);
  await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  const pass = (seconds) => page.evaluate((amount) => window.ainaion.advance(amount), seconds);
  const look = async () => {
    const seen = await page.evaluate(() => {
      const { meeting, position, isCameraFollowingThrough } = window.ainaion.state();
      return { meeting, position, isCameraFollowingThrough, asks: document.getElementById('invitation').dataset.asks, failure: document.body.dataset.state === 'failed' && document.getElementById('notice').textContent };
    });
    if (seen.failure) throw new Error(seen.failure);
    return seen;
  };
  const drag = async (radians) => {
    const pixels = Math.max(-600, Math.min(600, radians / DRAG_RADIANS_PER_PIXEL));
    await page.mouse.move(640, 300);
    await page.mouse.down();
    await page.mouse.move(640 + pixels, 300, { steps: 3 });
    await page.mouse.up();
  };
  const until = async (what, isSo, most, pace = BETWEEN) => {
    for (let seconds = 0; seconds <= most; seconds += pace) {
      const seen = await look();
      if (isSo(seen)) return seen;
      await pass(pace);
    }
    throw new Error(`${what}: not within ${most} s, ${JSON.stringify(await look())}`);
  };
  const shoot = async (moment) => {
    if (!folder) return;
    const image = await page.evaluate(() => window.ainaion.capture(640, 360));
    await writeFile(`${folder}/${name.replaceAll(' ', '-')}-${moment}.png`, Buffer.from(image.split(',')[1], 'base64'));
  };
  const followFrames = (seconds) => page.evaluate((count, pace) => {
    const frames = [];
    while (frames.length < count && (!frames.length || !frames.at(-1).isOver)) {
      window.ainaion.advance(pace);
      const { meeting, isCameraFollowingThrough, gaze } = window.ainaion.state();
      frames.push({ isBehind: isCameraFollowingThrough || (meeting?.holdsCamera ?? false), isOver: meeting === null, gaze });
    }
    return frames;
  }, Math.round(seconds * FRAMES), 1 / FRAMES);
  const press = async () => {
    await page.keyboard.down(key);
    await pass(0.1);
    if (!holds) await page.keyboard.up(key);
  };
  const metresBetween = (one, other) => Math.hypot(...one.position.map((value, axis) => value - other.position[axis]));

  if (isEarly) {
    await pass(1);
    await press();
  } else {
    await until('asks', ({ asks }) => asks === 'walk', 15);
    for (let turned = 0; Math.abs(turned) < Math.abs(looks); turned += Math.sign(looks) * 0.7) await drag(Math.sign(looks) * 0.7);
    await pass(LOOKS_ONLY);
    const { meeting, asks } = await look();
    if (meeting.errand !== 'sink' || asks !== 'walk') throw new Error(`looking alone started it: ${meeting.errand}, ${asks}`);
    await press();
  }
  await until('rises', ({ meeting, asks }) => meeting.errand === 'rise' && asks === 'nothing', isEarly ? 15 : 1);
  await pass(7);
  const { meeting: { besideBeing } } = await look();
  if (besideBeing < CLEAR_OF_BACK) throw new Error(`the being hides the Wendigo: ${besideBeing.toFixed(2)} rad apart`);
  await shoot('rises');
  let ahead = null;
  await until('is led through', ({ meeting }) => {
    ahead = meeting.isInRoom && meeting.atDoor ? meeting.atDoor.ahead : ahead;
    return !meeting.isInRoom;
  }, CROSSES_BY);
  if (!(ahead < 0)) throw new Error(`went in from the side of the Wendigo: ${ahead}`);
  await shoot('through');
  const frames = await followFrames(GLANCES_AFTER);
  if (glances) await drag(glances);
  const turnsFrom = frames.length;
  frames.push(...await followFrames(GONE_BY));
  const through = frames.findIndex(({ isBehind }) => !isBehind);
  const back = frames.findIndex(({ isBehind }, at) => at > through && isBehind);
  if (through < 0 || back >= 0) throw new Error(`the camera ${through < 0 ? 'never came out' : `went back into the room ${((back - through) / FRAMES).toFixed(2)} s after it came out`}`);
  const turns = frames.map(({ gaze }, at) => (at <= through || at === turnsFrom ? 0 : Math.acos(Math.min(1, gaze.reduce((sum, value, axis) => sum + value * frames[at - 1].gaze[axis], 0)))));
  const quickest = Math.max(...turns);
  if (quickest > MOST_TURN) throw new Error(`the camera jumped by ${quickest.toFixed(2)} rad, ${((turns.indexOf(quickest) - through) / FRAMES).toFixed(2)} s after it came out`);
  if (!frames.at(-1).isOver) throw new Error(`the door is not gone after ${GONE_BY} s`);
  const gone = await look();
  const isAtWhales = ({ position }) => Math.acos(position.reduce((sum, value, axis) => sum + value * WHALES_AT[axis], 0) / Math.hypot(...position)) < NEAR;
  if (!isAtWhales(gone)) throw new Error(`came out elsewhere: ${gone.position}`);
  await shoot('out');
  if (holds) await page.keyboard.up(key);
  await pass(1);
  const rested = await look();
  if (!glances && rested.asks !== 'look') throw new Error('was not told how to look around');
  await pass(1);
  const drift = metresBetween(await look(), rested);
  if (drift > DRIFTS) throw new Error(`walked ${drift.toFixed(1)} m by itself`);
  await page.keyboard.down('KeyW');
  await pass(1.5);
  await page.keyboard.up('KeyW');
  const walked = metresBetween(await look(), rested);
  if (walked < WALKS_AT_LEAST) throw new Error(`was not free: ${walked.toFixed(2)} m in 1.5 s`);
  await shoot('free');
  await page.close();
  return `ok ${name}: free after ${(frames.length / FRAMES).toFixed(1)} s, turns at most ${quickest.toFixed(3)} rad a frame`;
}

const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const waiting = WAYS.filter(({ name }) => only === 'all' || name === only);
await Promise.all(Array.from({ length: TOGETHER }, async () => {
  for (let way = waiting.shift(); way; way = waiting.shift()) {
    await goThrough(browser, way).then(console.log, ({ message }) => {
      console.log(`FAIL ${way.name}: ${message}`);
      process.exitCode = 1;
    });
  }
}));
server.closeAllConnections();
server.close();
await browser.close();
process.exit();
