/** @central Takes the graphics card away from the world while somebody is in it, as a Mac does when it resets the card, and fails unless the loading story covers the loss, no error is shown, and the visitor goes on where they stood with time passing again on a new card. Then it takes the card away while the world is still loading, which must neither end the page nor lose the kept life. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const LOADING_MILLISECONDS = 600000;
const STANDS_WITHIN = 1;
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const page = await browser.newPage();
await page.setViewport({ width: 320, height: 180 });
await page.evaluateOnNewDocument(() => {
  const cards = [];
  const { requestDevice } = GPUAdapter.prototype;
  GPUAdapter.prototype.requestDevice = async function (...asked) {
    const card = await requestDevice.apply(this, asked);
    cards.push(card);
    return card;
  };
  window.cards = () => cards.length;
  window.loseCard = () => cards.at(-1).destroy();
  window.told = [];
  const look = () => {
    const { state, story } = document.body?.dataset ?? {};
    const now = `${state} ${story ?? 'told'}`;
    if (state && window.told.at(-1) !== now) window.told.push(now);
  };
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-story', 'data-state'] });
});

const failures = [];
const check = (isSo, what) => {
  console.log(`${isSo ? 'ok' : 'FAIL'} ${what}`);
  if (!isSo) failures.push(what);
};
const runsOnCard = (count) => page.waitForFunction((cards) => document.body.dataset.state === 'failed' || (window.cards() === cards && document.body.dataset.state === 'running'), { timeout: LOADING_MILLISECONDS }, count);
const seconds = async () => (await page.metrics()).Timestamp;
const standing = () => page.evaluate(() => window.ainaion.state().position);
const metresBetween = (one, other) => Math.hypot(...one.map((value, axis) => value - other[axis]));
const told = () => page.evaluate(() => window.told.splice(0));
const kept = () => page.evaluate(() => Object.keys(localStorage).some((name) => name.startsWith('ainaion-life-')));

try {
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen=life`);
  await runsOnCard(1);
  await page.evaluate(() => {
    document.querySelector('#menu [data-place="sand"]').click();
    window.ainaion.advance(6);
  });
  const left = await standing();
  await told();
  const lostAt = await seconds();
  await page.evaluate(() => window.loseCard());
  await runsOnCard(2);
  const tookSeconds = (await seconds()) - lostAt;
  const states = await told();
  check(states[0] === 'loading told' && states.at(-1) === 'running over' && !states.some((state) => state.startsWith('failed')), `the loading story covers the loss: ${states.join(', ')}`);
  const found = await standing();
  check(metresBetween(left, found) < STANDS_WITHIN, `the being stands ${metresBetween(left, found).toFixed(2)} m from where it was, ${tookSeconds.toFixed(0)} s later`);
  const isDrawn = await page.evaluate(async () => {
    const before = window.ainaion.state().seconds;
    window.ainaion.advance(0.5);
    const picture = await window.ainaion.capture(64, 36);
    return picture.length > 1000 && window.ainaion.state().seconds > before && document.body.dataset.state === 'running';
  });
  check(isDrawn, 'time passes and the new card draws');

  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.waitForFunction(() => window.cards() === 1, { timeout: LOADING_MILLISECONDS });
  await page.evaluate(() => window.loseCard());
  await runsOnCard(2);
  check(!(await told()).some((state) => state.startsWith('failed')), 'a card lost while the world loads shows no error');
  check((await kept()) && metresBetween(found, await standing()) < STANDS_WITHIN + 1, 'the kept life is not lost with it');
} catch (error) {
  check(false, error.message);
}
await browser.close();
server.closeAllConnections();
server.close();
process.exitCode = failures.length > 0 ? 1 : 0;
