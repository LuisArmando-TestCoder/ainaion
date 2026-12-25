/** @central Fails when a silent place keeps the sound after the being has left it. It listens to the real output of the built page in real time: the being stays in the great temple, in the white halls and beside two singing giants until the place has taken its sound, leaves by the menu, on foot, through a portal of its own or with the page hidden for a while, and the music and the world must both be heard again. Through the Wendigo's door it comes from the halls to the temple, and leaves from there. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { openOwnPortal, faceOwnPortal } from './own-portal.mjs';

const LOADING_MILLISECONDS = 900000;
const SILENT_BELOW = -100;
const HEARD_ABOVE = -75;
const FALLS_WITHIN = 40;
const RETURNS_WITHIN = 25;
const HIDDEN_MILLISECONDS = 5000;
const CAVES = 3000;
const DEEP_IN_HALLS = 3;
const LAND = ['grass', 'rock', 'sand', 'snow', 'water', 'wood'];

const server = createServer(async (_, response) => response.setHeader('content-type', 'text/html').end(await readFile('dist/index.html')));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: [...browserArgs, '--autoplay-policy=no-user-gesture-required'], protocolTimeout: LOADING_MILLISECONDS });
const page = await browser.newPage();
const failures = [];
page.on('pageerror', ({ message }) => failures.push(`page error: ${message}`));
await page.setViewport({ width: 240, height: 135 });
await page.evaluateOnNewDocument(() => {
  window.outputs = [];
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination && this.context instanceof AudioContext) {
      const meter = new AnalyserNode(this.context, { fftSize: 32768 });
      connect.call(this, meter);
      window.outputs.push(meter);
    }
    return connect.call(this, to, ...rest);
  };
});
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading' && window.ainaion.caves(), { timeout: LOADING_MILLISECONDS });
await page.evaluate(() => {
  const DRAWS_EVERY = 0.12;
  const samples = new Float32Array(32768);
  const decibels = (meter) => {
    meter.getFloatTimeDomainData(samples);
    return 20 * Math.log10(Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length) + 1e-9);
  };
  window.play = async (seconds) => {
    const { context } = window.outputs[0];
    const ends = context.currentTime + seconds;
    for (let [last, drawn] = [context.currentTime, 0]; context.currentTime < ends; ) {
      const now = context.currentTime;
      window.ainaion.advance(Math.max(1 / 60, Math.min(0.25, now - last)));
      last = now;
      if (now - drawn > DRAWS_EVERY) {
        window.ainaion.showFrame(DRAWS_EVERY);
        drawn = now;
      }
      await new Promise(requestAnimationFrame);
    }
    return window.outputs.map(decibels);
  };
});

const play = (seconds) => page.evaluate((lasts) => window.play(lasts), seconds);
const pick = (place) => page.evaluate((name) => document.querySelector(`#menu [data-place="${name}"]`).click(), place);
const listenUntil = async (isSo, seconds) => {
  let levels = [];
  for (let second = 0; second < seconds; second++) {
    levels = await play(1);
    if (isSo(levels)) return { levels, second };
  }
  return { levels, second: null };
};
const isHeard = (levels) => levels.every((level) => level > HEARD_ABOVE);
const takenFrom = { temple: ([, music]) => music, halls: (levels) => Math.max(...levels) };

const enterHalls = () => page.evaluate((deep) => {
  const { up, across, inward, radius, gallery } = window.ainaion.caves();
  const [aside, floor, ahead] = gallery;
  const spot = up.map((value, axis) => radius * value + aside * across[axis] + (ahead + deep) * inward[axis]);
  window.ainaion.perchAt(spot.map((value) => (value / Math.hypot(...spot)) * (radius + floor)), inward);
}, DEEP_IN_HALLS);
const throughWendigosDoor = async () => {
  await page.evaluate(() => {
    const { hall, inward, across } = window.ainaion.caves();
    window.ainaion.perchAt(hall.map((value, axis) => value - 22 * inward[axis]), inward.map((value, axis) => Math.cos(0.75) * value + Math.sin(0.75) * across[axis]));
    window.ainaion.advance(0.5);
  });
  const until = async (isSo, most) => {
    for (let second = 0; second < most; second++) {
      if (isSo(await page.evaluate(() => ({ ...window.ainaion.state().monster, height: Math.hypot(...window.ainaion.state().position) })))) return;
      await page.evaluate(() => { window.ainaion.advance(1); window.ainaion.showFrame(0.1); });
    }
    throw new Error('the Wendigo did not lead him out of the halls');
  };
  await page.keyboard.down('KeyW');
  await until(({ errand, metres }) => errand === 'rise' && metres < 12, 12);
  await page.keyboard.up('KeyW');
  await until(({ errand }) => errand === 'close', 70);
  await page.keyboard.down('KeyW');
  await until(({ height }) => height < CAVES, 16);
  await play(1);
  await page.keyboard.up('KeyW');
};

const downTheStairs = () => page.evaluate(async () => {
  const METRES = 176;
  const PACE = 8;
  const { position, gaze } = window.ainaion.state();
  const height = Math.hypot(...position);
  const along = gaze.reduce((sum, value, axis) => sum + (value * position[axis]) / height, 0);
  const out = gaze.map((value, axis) => (along * position[axis]) / height - value);
  const length = Math.hypot(...out);
  for (let metres = 0; metres <= METRES; metres += PACE) {
    window.ainaion.standAt(position.map((value, axis) => value + (out[axis] / length) * metres), out);
    await window.play(0.3);
  }
});
const throughOwnPortal = async () => {
  await pick('sand');
  await page.evaluate(() => window.ainaion.givePortals());
  await play(1);
  await openOwnPortal(page);
  await faceOwnPortal(page);
  await page.keyboard.down('KeyW');
  await play(3);
  await page.keyboard.up('KeyW');
};
const hiddenThenOut = async () => {
  const other = await browser.newPage();
  await other.bringToFront();
  await pause(HIDDEN_MILLISECONDS);
  await other.close();
  await page.bringToFront();
  await pick('grass');
};
const PLACES = {
  temple: { enter: () => pick('temple'), measured: 'temple' },
  halls: { enter: enterHalls, measured: 'halls' },
  'the temple behind the Wendigo\'s door': { enter: throughWendigosDoor, measured: 'temple' },
};
const visits = [
  ['the temple behind the Wendigo\'s door', 'the menu, to grass', () => pick('grass')],
  ...LAND.map((place) => ['temple', `the menu, to ${place}`, () => pick(place)]),
  ['temple', 'the stairs', downTheStairs],
  ['temple', 'his own portal', throughOwnPortal],
  ['halls', 'the menu, to grass', () => pick('grass')],
  ['halls', 'the menu, to the cave', () => pick('cave')],
  ['halls', 'a hidden page', hiddenThenOut],
];
const expectReturn = async (name) => {
  const { levels, second } = await listenUntil(isHeard, RETURNS_WITHIN);
  if (second === null) failures.push(`${name}: still silent after ${RETURNS_WITHIN} s, world and music at ${levels.map((level) => level.toFixed(0)).join(' and ')} dB`);
  else console.log(`ok ${name}: heard again after ${second + 1} s`);
};
try {
  await page.evaluate(() => window.ainaion.advance(1));
  for (const [place, way, leave] of visits) {
    const { enter, measured } = PLACES[place];
    await enter();
    const { second } = await listenUntil((levels) => takenFrom[measured](levels) < SILENT_BELOW, FALLS_WITHIN);
    if (second === null) failures.push(`${place}: it never took the sound`);
    await leave();
    await expectReturn(`${place}, left by ${way}`);
  }
  await pick('temple');
  await play(1);
  await pick('snow');
  await expectReturn('temple, left in the middle of its fade');
  await page.evaluate(() => window.ainaion.befriendLittleGiant());
  await pick('giant');
  const isSinging = () => page.evaluate(() => window.ainaion.state().littleGiant.meeting !== null);
  for (let second = 0; second < 40 && !(await isSinging()); second++) await play(1);
  if (!(await isSinging())) failures.push('the two giants did not sing');
  await play(5);
  await pick('snow');
  await expectReturn('two singing giants, left in the middle of their song');
} catch (error) {
  failures.push(error.message);
}
failures.forEach((failure) => console.log(`FAIL ${failure}`));
if (!failures.length) console.log('ok the sound comes back after every silent place');
await browser.close();
server.closeAllConnections();
server.close();
process.exitCode = failures.length ? 1 : 0;
