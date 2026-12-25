/** @central Goes through the first door in every way a visitor may, from both of its sides, straight, slanted and running, with real keys and mouse. Each time the being must come out at the place of the whales, stand still when no key is held, turn its camera at once, and find the door gone soon after. From the crossing on every single frame is followed: the camera goes through once, never back, and never jumps: node scripts/verify-arrival.mjs [page] [one way or all] [folder for pictures]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [pagePath = 'dist/index.html', only = 'all', folder] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const DRAG_RADIANS_PER_PIXEL = 0.005;
const WHALES_AT = [0.9674, 0.0827, -0.2395];
const NEAR = 0.1;
const BESIDE = 2.6;
const TURN = 0.25;
const AIMED = 0.2;
const TOGETHER = 2;
const GONE_BY = 5;
const DRIFTS = 0.6;
const FRAMES = 60;
const FOLLOWED_SECONDS = 4;
const MOST_TURN = 0.12;
const WAYS = [
  { name: 'front', side: -1, slant: 0 },
  { name: 'front slanted', side: -1, slant: 1 },
  { name: 'front running', side: -1, slant: 0, runs: true },
  { name: 'front looking around', side: -1, slant: 0, glances: 2.2 },
  { name: 'behind', side: 1, slant: 0 },
  { name: 'behind slanted', side: 1, slant: -1 },
  { name: 'behind looking around', side: 1, slant: 0, glances: -2.2 },
  { name: 'behind running', side: 1, slant: 0.6, runs: true },
];
const html = await readFile(pagePath);
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
if (folder) await mkdir(folder, { recursive: true });

async function goThrough(browser, { name, side, slant, runs, glances = 0 }) {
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
  const until = async (what, isSo, most, pace = 0.5) => {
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
  const followFrames = (seconds) => page.evaluate((count, pace) => Array.from({ length: count }, () => {
    window.ainaion.advance(pace);
    const { meeting, isCameraFollowingThrough, gaze } = window.ainaion.state();
    return { isBehind: isCameraFollowingThrough, inRoom: meeting?.holdsCamera ?? false, gaze };
  }), Math.round(seconds * FRAMES), 1 / FRAMES);
  const walkTo = async (across, ahead, isThere, pace = TURN) => {
    for (let step = 0; step < 20 / pace; step++) {
      const { meeting } = await look();
      if (!meeting?.isInRoom || !meeting.atDoor) return;
      const { atDoor } = meeting;
      if (isThere(atDoor)) return;
      const wanted = Math.atan2(across - atDoor.across, ahead - atDoor.ahead);
      const off = wanted - atDoor.looks;
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > AIMED) {
        await page.keyboard.up('KeyW');
        await drag(Math.atan2(Math.sin(off), Math.cos(off)));
      } else await page.keyboard.down('KeyW');
      await pass(pace);
    }
    throw new Error(`could not walk to ${across}, ${ahead}: ${JSON.stringify((await look()).meeting)}`);
  };
  const within = (across, ahead) => (at) => Math.hypot(across - at.across, ahead - at.ahead) < 0.8;

  await until('asks', ({ asks }) => asks === 'look', 15);
  await drag(-0.4);
  await until('opens', ({ meeting }) => meeting?.atDoor && meeting.openness >= 1, 60);
  if (side > 0) {
    await walkTo(BESIDE, -1.5, within(BESIDE, -1.5));
    await walkTo(BESIDE, 1.5, within(BESIDE, 1.5));
  }
  await walkTo(slant * 1.5, side * 2.4, within(slant * 1.5, side * 2.4));
  if (runs) await page.keyboard.down('ShiftLeft');
  await walkTo(0, -side * 0.3, () => false, 1 / 20);
  const { meeting } = await look();
  if (meeting?.atDoor && Math.sign(meeting.atDoor.ahead) !== -side) throw new Error(`went in from the other side: ${JSON.stringify(meeting.atDoor)}`);
  await page.keyboard.up('KeyW');
  if (runs) await page.keyboard.up('ShiftLeft');
  await shoot('through');
  const isAtWhales = ({ position }) => Math.acos(position.reduce((sum, value, axis) => sum + value * WHALES_AT[axis], 0) / Math.hypot(...position)) < NEAR;
  const frames = await followFrames(0.5);
  if (glances) await drag(glances);
  const turnsFrom = frames.length;
  frames.push(...await followFrames(FOLLOWED_SECONDS));
  const through = frames.findIndex(({ isBehind }) => !isBehind);
  const back = frames.findIndex(({ isBehind, inRoom }, at) => at > through && (isBehind || inRoom));
  if (through < 0 || back >= 0) throw new Error(`the camera ${through < 0 ? 'never came out' : `went back into the room ${((back - through) / FRAMES).toFixed(2)} s after it came out`}`);
  const turns = frames.map(({ gaze }, at) => (at <= through || at === turnsFrom ? 0 : Math.acos(Math.min(1, gaze.reduce((sum, value, axis) => sum + value * frames[at - 1].gaze[axis], 0)))));
  const quickest = Math.max(...turns);
  if (quickest > MOST_TURN) throw new Error(`the camera jumped by ${quickest.toFixed(2)} rad, ${((turns.indexOf(quickest) - through) / FRAMES).toFixed(2)} s after it came out`);
  const stopped = await look();
  if (!isAtWhales(stopped)) throw new Error(`came out elsewhere: ${stopped.position}`);
  await shoot('out');
  await until('the door is gone', ({ meeting }) => !meeting || (!meeting.holdsCamera && meeting.openness === 0), GONE_BY - FOLLOWED_SECONDS);
  await pass(2);
  const rested = await look();
  if (!isAtWhales(rested)) throw new Error(`was taken elsewhere: ${rested.position}`);
  const drift = Math.hypot(...rested.position.map((value, axis) => value - stopped.position[axis]));
  if (drift > DRIFTS) throw new Error(`walked ${drift.toFixed(1)} m by itself`);
  await shoot('free');
  await page.close();
  return `ok ${name}: drifts ${drift.toFixed(2)} m, camera out after ${(through / FRAMES).toFixed(2)} s, turns at most ${quickest.toFixed(3)} rad a frame`;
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
