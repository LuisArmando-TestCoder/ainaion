/** @central Plays what no single test can: the staff glider from where it waits to a landing and back onto the being's back, the great ship boarded with that staff, flown and landed, and the wreck begun from different parts. It uses the keys a visitor uses, and fails with the step that did not happen. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const LOADING_MILLISECONDS = 600000;
const BEGIN_WITH_PARTS = [2, 5];

const server = createServer(async (_, response) => response.setHeader('content-type', 'text/html').end(await readFile('dist/index.html')));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
let failed = 0;

const tools = () => {
  const { advance, state } = window.ainaion;
  const press = (code, isDown) => window.dispatchEvent(new KeyboardEvent(isDown ? 'keydown' : 'keyup', { code }));
  const hold = (codes, seconds) => {
    codes.forEach((code) => press(code, true));
    advance(seconds);
    codes.forEach((code) => press(code, false));
  };
  const until = (told, isSo, most, codes = []) => {
    codes.forEach((code) => press(code, true));
    let waited = 0;
    for (; waited < most && !isSo(state()); waited += 0.1) advance(0.1);
    codes.forEach((code) => press(code, false));
    if (!isSo(state())) throw new Error(`${told}: not within ${most} s. ${JSON.stringify({ glider: state().glider, adventure: state().adventure })}`);
    return waited;
  };
  const go = (place) => {
    document.querySelector(`#menu [data-place="${place}"]`).click();
    advance(1);
  };
  window.play = { hold, until, go, advance, state };
};

const glide = () => {
  const { hold, until, go, state } = window.play;
  go('glider');
  hold(['KeyG'], 0.1);
  until('the staff is taken and its wing opens', ({ glider }) => glider.stage === 'open', 8);
  until('the being leaps from the edge and flies', ({ glider }) => glider.stage === 'flying', 12, ['KeyW', 'Space']);
  const from = state().position;
  const flown = until('it lands', ({ glider }) => glider.stage !== 'flying', 180);
  const metres = Math.hypot(...state().position.map((value, axis) => value - from[axis]));
  if (flown < 5 || metres < 40) throw new Error(`the flight was only ${flown.toFixed(1)} s and ${metres.toFixed(0)} m long`);
  until('the staff goes back by itself', ({ glider }) => glider.stage === 'back', 15);
  return `the glider flew ${metres.toFixed(0)} m in ${flown.toFixed(0)} s, landed and went onto the back`;
};

const fly = () => {
  const { hold, until, go, state } = window.play;
  go('great-ship');
  let walked = 0;
  for (; walked < 30 && state().adventure.inside.led === 'free'; walked += 0.6) {
    hold(['KeyW'], 0.5);
    hold(['KeyE'], 0.1);
  }
  const carried = state().glider.stage;
  until('the hatch comes down', ({ adventure }) => adventure.inside.hatch > 0.8, 8);
  until('the being climbs in by himself', ({ adventure }) => adventure.mode === 'standing', 40);
  until('the ship lifts off', ({ adventure }) => adventure.mode === 'flying', 12, ['Space']);
  hold(['KeyW', 'ShiftLeft', 'ArrowUp'], 1);
  hold(['KeyW'], 4);
  const fast = state().adventure.metresPerSecond;
  let asked = 0;
  for (; asked < 60 && state().adventure.mode === 'flying'; asked += 1) {
    hold(['KeyE'], 0.1);
    hold([], 0.9);
  }
  until('the ship lands', ({ adventure }) => adventure.mode === 'standing', 60);
  hold(['KeyE'], 0.1);
  until('the being gets up', ({ adventure }) => adventure.mode === 'afoot', 3);
  until('the being walks out and the hatch shuts', ({ adventure }) => adventure.inside.led === 'free' && adventure.inside.hatch === 0 && adventure.inside.rooms === 'absent', 40);
  if (state().glider.stage !== carried) throw new Error(`the staff was ${carried} before the flight and ${state().glider.stage} after it`);
  return `the great ship was boarded with the staff ${carried}, flew at ${fast.toFixed(0)} m/s, landed and was left`;
};

const accompany = () => {
  const { hold, until, go, state } = window.play;
  go('great-ship');
  const metresAway = () => Math.hypot(...state().position.map((value, axis) => value - state().adventure.at[axis]));
  const stands = ({ adventure }) => adventure.company === 'ground';
  hold(['KeyN'], 0.1);
  const climbed = until('the empty ship goes up', ({ adventure }) => adventure.company === 'above', 40);
  hold(['KeyW'], 8);
  hold([], 6);
  const { height } = state().adventure;
  if (height < 140) throw new Error(`the ship keeps company only ${height.toFixed(0)} m up`);
  hold(['KeyN'], 0.1);
  const came = until('the called ship lands', stands, 45);
  if (metresAway() > 125) throw new Error(`it landed ${metresAway().toFixed(0)} m away`);
  const landed = metresAway();
  hold(['KeyN'], 0.1);
  hold([], 8);
  go('grass');
  hold([], 2);
  hold(['KeyN'], 0.1);
  until('it follows a leap across the world and lands there', stands, 60);
  hold(['KeyN'], 0.1);
  hold([], 8);
  go('great-ship');
  if (!stands(state()) || metresAway() > 60) throw new Error(`the menu found the ship ${state().adventure.company}, ${metresAway().toFixed(0)} m away`);
  return `the empty ship went up in ${climbed.toFixed(0)} s, kept company ${height.toFixed(0)} m up and landed ${landed.toFixed(0)} m away ${came.toFixed(0)} s after the call`;
};

const beginWith = (part) => {
  const { until, go, advance, state } = window.play;
  go('ship-crash');
  until('all the parts lie on the ground', ({ adventure }) => adventure.chapter === 'searching' && adventure.lying.length === 8, 180);
  const place = state().adventure.lying[part];
  window.ainaion.standAt(place);
  advance(0.5);
  until(`the ship begins with part ${part}`, ({ adventure }) => adventure.chapter === 'gathering', 12, ['KeyE']);
  advance(5);
  const { broken, lying } = state().adventure;
  return `the wreck was begun with part ${part}; ${lying.length} parts still lie, ${broken} rocks broken`;
};

const played = async (acts) => {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => { failed += 1; console.log(`not ok page error: ${message}`); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`, { timeout: LOADING_MILLISECONDS });
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  await page.evaluate(tools);
  for (const [act, given] of acts) {
    try {
      console.log(`ok ${await page.evaluate(act, given)}`);
    } catch ({ message }) {
      failed += 1;
      console.log(`not ok ${act.name}: ${message.split('\n')[0]}`);
    }
  }
  await page.close();
};

await played([[glide], [fly], [accompany]]);
for (const part of BEGIN_WITH_PARTS) await played([[beginWith, part]]);
await browser.close();
server.closeAllConnections();
server.close();
process.exitCode = failed > 0 ? 1 : 0;
