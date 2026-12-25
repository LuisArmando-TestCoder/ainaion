/** @central Begins the world in every way a visitor may: touching nothing, holding a key, or tapping keys and turning the camera all along, with real keys and mouse. Each time everything must play by itself without a hint, no key may change it, the being must be led through the first door from its own side to the place of the whales, and be free at that moment and told how to walk and look, each line until it is done. The browser keeps the sound asleep until the first touch, and then it must wake. The page is asked without a user gesture, which would wake the sound. From the crossing on every single frame is followed: the camera goes through once, never back, and never jumps: node scripts/verify-arrival.mjs [page] [one way or all] [folder for pictures]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { setTimeout as pause } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [pagePath = 'dist/index.html', only = 'all', folder] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const LOOKS_EVERY = 500;
const DRAG_RADIANS_PER_PIXEL = 0.005;
const WHALES_AT = [0.9674, 0.0827, -0.2395];
const NEAR = 0.1;
const TOGETHER = 2;
const RISES_BY = 8;
const CROSSES_BY = 26;
const BURST = 0.9;
const LISTENS_MILLISECONDS = 1500;
const HANDS_OFF = 0.7;
const GONE_BY = 5;
const BETWEEN = 0.25;
const CLEAR_OF_BACK = 0.13;
const FRAMES = 60;
const GLANCES_AFTER = 0.5;
const MOST_TURN = 0.12;
const DRIFTS = 0.1;
const WALKS_AT_LEAST = 0.8;
const WAYS = [
  { name: 'touches nothing' },
  { name: 'holds W all along', holds: 'KeyW', glances: 2.2 },
  { name: 'holds S all along', holds: 'KeyS' },
  { name: 'taps and turns all along', taps: ['KeyD', 'KeyA', 'Space', 'KeyT', 'KeyE'], glances: -2.2 },
];
const html = await readFile(pagePath);
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
if (folder) await mkdir(folder, { recursive: true });

async function goThrough(browser, { name, holds, taps, glances = 0 }) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluateOnNewDocument(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination && this.context instanceof AudioContext) {
        window.output = new AnalyserNode(this.context, { fftSize: 32768 });
        connect.call(this, window.output);
      }
      return connect.call(this, to, ...rest);
    };
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen=opening`);
  const devtools = await page.createCDPSession();
  const untouched = async (run, ...given) => {
    const { result, exceptionDetails } = await devtools.send('Runtime.evaluate', { expression: `(${run})(...${JSON.stringify(given)})`, awaitPromise: true, returnByValue: true, userGesture: false });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  for (let waited = 0; await untouched(() => document.body.dataset.state === 'loading' || !window.ainaion); waited += LOOKS_EVERY) {
    if (waited > LOADING_MILLISECONDS) throw new Error('the page never loaded');
    await pause(LOOKS_EVERY);
  }
  const pass = (seconds) => untouched((amount) => window.ainaion.advance(amount), seconds);
  const look = async () => {
    const seen = await untouched(() => {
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
    const image = await untouched(() => window.ainaion.capture(640, 360));
    await writeFile(`${folder}/${name.replaceAll(' ', '-')}-${moment}.png`, Buffer.from(image.split(',')[1], 'base64'));
  };
  const followFrames = (seconds) => untouched((count, pace) => {
    const frames = [];
    while (frames.length < count && (!frames.length || !frames.at(-1).isOver)) {
      window.ainaion.advance(pace);
      const { meeting, isCameraFollowingThrough, gaze } = window.ainaion.state();
      frames.push({ isBehind: isCameraFollowingThrough || (meeting?.holdsCamera ?? false), isOver: meeting === null, gaze });
    }
    return frames;
  }, Math.round(seconds * FRAMES), 1 / FRAMES);
  const keepBusy = async () => {
    for (const key of taps ?? []) await page.keyboard.press(key);
    if (taps) await drag(HANDS_OFF);
  };
  const wakesSound = async () => {
    const before = await untouched(() => window.output.context.state);
    if (before !== 'suspended') throw new Error(`nobody touched anything and the sound was ${before}`);
    await page.keyboard.press('KeyH');
    await pause(LISTENS_MILLISECONDS);
    const { state, peak } = await untouched(() => {
      const samples = new Float32Array(window.output.fftSize);
      window.output.getFloatTimeDomainData(samples);
      return { state: window.output.context.state, peak: Math.max(...samples.map(Math.abs)) };
    });
    if (state !== 'running') throw new Error(`the first key left the sound ${state}`);
    if (peak > BURST) throw new Error(`the first key let out a burst of ${peak.toFixed(2)}`);
  };
  const metresBetween = (one, other) => Math.hypot(...one.position.map((value, axis) => value - other.position[axis]));

  if (holds) await page.keyboard.down(holds);
  await keepBusy();
  await until('rises by itself', ({ meeting }) => meeting.errand === 'rise', RISES_BY);
  await pass(7);
  const { meeting: { besideBeing } } = await look();
  if (!taps && besideBeing < CLEAR_OF_BACK) throw new Error(`the being hides the Wendigo: ${besideBeing.toFixed(2)} rad apart`);
  await shoot('rises');
  let ahead = null;
  await keepBusy();
  await until('is led through', ({ meeting, asks }) => {
    if (asks !== '') throw new Error(`asked for ${asks} while nothing can be done`);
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
  if (!holds && !taps) await wakesSound();
  await pass(1);
  if (holds) await page.keyboard.up(holds);
  await pass(1);
  const rested = await look();
  const isTold = (hint) => rested.asks.split(' ').includes(hint);
  if (!isTold('look') || isTold('walk') === Boolean(holds)) throw new Error(`was told "${rested.asks}"`);
  await pass(1);
  const drift = metresBetween(await look(), rested);
  if (drift > DRIFTS) throw new Error(`walked ${drift.toFixed(1)} m by itself`);
  await page.keyboard.down('KeyW');
  await pass(1.5);
  await page.keyboard.up('KeyW');
  await drag(0.4);
  await pass(BETWEEN);
  const moved = await look();
  if (moved.asks !== '') throw new Error(`still told ${moved.asks} after walking and looking`);
  const walked = metresBetween(moved, rested);
  if (walked < WALKS_AT_LEAST) throw new Error(`was not free: ${walked.toFixed(2)} m in 1.5 s`);
  await shoot('free');
  await page.close();
  return `ok ${name}: free after ${(frames.length / FRAMES).toFixed(1)} s, turns at most ${quickest.toFixed(3)} rad a frame`;
}

const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: [...browserArgs, '--autoplay-policy=document-user-activation-required'], protocolTimeout: LOADING_MILLISECONDS });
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
