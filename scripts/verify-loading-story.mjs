/** @central Looks at the loading story in a real browser with scripts switched off. Every sign is compared, stitch by stitch, with what the font Yarndings 20 itself draws for that letter; every line must stand alone, whole and in the middle of a desktop and of a phone; with less motion asked for nothing may move; a busy script may not stop the flicker, looked at in the last line; and with scripts on, the story must end when the white room is drawn: node scripts/verify-loading-story.mjs [page]. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { LINE_SECONDS, LOADING_STORY } from '../src/app/loading-story.ts';
import { browserArgs, browserPath } from './browser-path.mjs';
import { LAST_LINE_SECONDS } from './flicker.mjs';

const [pagePath = 'dist/index.html'] = process.argv.slice(2);
const SCREENS = [{ width: 1440, height: 810, deviceScaleFactor: 2 }, { width: 1280, height: 720 }, { width: 360, height: 740, deviceScaleFactor: 3 }];
const READ_AT = 0.68;
const OFF_CENTRE_PIXELS = 1;
const BUSY_MILLISECONDS = 2000;
const LEAST_PICTURES_WHILE_BUSY = 20;
const LOADING_MILLISECONDS = 300000;

const html = await readFile(pagePath);
const font = await readFile('assets/yarndings/yarndings20.ttf', 'base64');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/`;
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs });
const insist = (isSo, message) => {
  if (!isSo) throw new Error(message);
};

async function silentPage(screen, features = []) {
  const page = await browser.newPage();
  await page.setViewport(screen);
  await page.emulateMediaFeatures(features);
  await page.setJavaScriptEnabled(false);
  await page.goto(address);
  return page;
}

const wrongSigns = (page) => page.evaluate(async (data) => {
  const face = await new FontFace('Yarndings', `url(data:font/ttf;base64,${data})`).load();
  document.fonts.add(face);
  const em = 24;
  const inked = (draw) => {
    const pen = new OffscreenCanvas(em, em).getContext('2d');
    draw(pen);
    const { data: shades } = pen.getImageData(0, 0, em, em);
    const inks = Array.from({ length: em * em }, (_, at) => at).filter((at) => shades[4 * at + 3] > 127);
    const left = Math.min(...inks.map((at) => at % em));
    return inks.map((at) => at - left).join();
  };
  return [...document.querySelectorAll('#story symbol')].map((symbol) => ({ letter: symbol.id.at(-1), path: symbol.firstElementChild.getAttribute('d') })).filter(({ letter, path }) => {
    const own = inked((pen) => pen.fill(new Path2D(path)));
    const real = inked((pen) => {
      pen.font = `${em}px Yarndings`;
      pen.fillText(letter, -1, 20);
    });
    return own === '' || own !== real;
  }).map(({ letter }) => letter);
}, font);

const linesSeenAt = (page, seconds) => page.evaluate((milliseconds) => {
  document.getAnimations().filter(({ effect }) => effect.target?.closest('#story')).forEach((animation) => {
    animation.pause();
    animation.currentTime = milliseconds;
  });
  const isSeen = (part) => getComputedStyle(part).opacity === '1';
  return [...document.querySelectorAll('#story p')].filter((line) => [...line.querySelectorAll('svg, b')].some(isSeen)).map((line) => {
    const { left, right, top, bottom, height } = line.getBoundingClientRect();
    const cell = line.querySelector('i').getBoundingClientRect().height;
    return { text: line.textContent, left, height, cell, aside: (left + right - innerWidth) / 2, down: (top + bottom - innerHeight) / 2 };
  });
}, 1000 * seconds);

async function readsWell(screen) {
  const page = await silentPage(screen);
  const count = await page.evaluate(() => document.querySelectorAll('#story p').length);
  for (let index = 0; index < count; index++) {
    const seen = await linesSeenAt(page, (index + READ_AT) * LINE_SECONDS);
    insist(seen.length === 1, `${screen.width} wide, line ${index + 1}: ${seen.length} lines are seen at once`);
    const [{ text, left, height, cell, aside, down }] = seen;
    insist(left >= 0 && height <= cell + OFF_CENTRE_PIXELS, `${screen.width} wide: "${text}" does not fit on one line`);
    insist(Math.abs(aside) <= OFF_CENTRE_PIXELS && Math.abs(down) <= OFF_CENTRE_PIXELS, `${screen.width} wide: "${text}" is ${aside}, ${down} pixels off the middle`);
  }
  const later = await linesSeenAt(page, (count - 1 + READ_AT) * LINE_SECONDS + 10 * LAST_LINE_SECONDS);
  insist(later.length === 1, 'the last line does not wait for a slow load');
  const wrong = await wrongSigns(page);
  insist(wrong.length === 0, `not the signs of the font: ${wrong.join(' ')}`);
  await page.close();
}

async function staysStill() {
  const page = await silentPage(SCREENS[0], [{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const { moving, lines, hidden } = await page.evaluate(() => ({
    moving: document.getAnimations().filter(({ effect }) => effect.target?.closest('#story')).length,
    lines: [...document.querySelectorAll('#story p')].filter((line) => getComputedStyle(line).display !== 'none').length,
    hidden: [...document.querySelectorAll('#story p:last-child :is(svg, b)')].filter((part) => getComputedStyle(part).opacity !== '1').length,
  }));
  insist(moving === 0 && lines === 1 && hidden === 0, `with less motion: ${moving} parts move, ${lines} lines are shown, ${hidden} parts are hidden`);
  await page.close();
}

async function flickersWhileBusy() {
  const page = await browser.newPage();
  await page.setViewport(SCREENS[1]);
  await page.setContent(html.toString().replace(/<script type="module">[\s\S]*<\/script>/, ''));
  await page.evaluate((seconds) => document.getAnimations().filter(({ effect }) => effect.target?.closest('#story')).forEach((animation) => (animation.currentTime = seconds * 1000)), (LOADING_STORY.length - 1) * LINE_SECONDS);
  await page.tracing.start({ categories: ['viz', 'blink.user_timing'] });
  await page.evaluate((milliseconds) => {
    const until = performance.mark('busy').startTime + milliseconds;
    while (new Event('still busy').timeStamp < until);
    performance.mark('free');
  }, BUSY_MILLISECONDS);
  const { traceEvents } = JSON.parse(Buffer.from(await page.tracing.stop()).toString());
  const at = (mark) => traceEvents.find(({ name }) => name === mark).ts;
  const drawn = traceEvents.filter(({ name, ts }) => name === 'Display::DrawAndSwap' && ts > at('busy') && ts < at('free')).length;
  insist(drawn >= LEAST_PICTURES_WHILE_BUSY, `the script was busy and only ${drawn} pictures of the story were drawn`);
  await page.close();
}

async function endsWithTheRoom() {
  const page = await browser.newPage();
  await page.setViewport({ width: 640, height: 360 });
  await page.goto(address);
  await page.waitForFunction(() => document.body.dataset.story === 'over', { timeout: LOADING_MILLISECONDS });
  const told = await page.evaluate(() => document.querySelector('#story i > b').getAnimations()[0]?.currentTime / 1000);
  insist(told >= LINE_SECONDS, `the white room cut the first line after ${told} s`);
  const { state, notice } = await page.evaluate(() => ({ state: document.body.dataset.state, notice: document.getElementById('notice').textContent }));
  insist(state === 'loading', `the story ended with the page ${state}: ${notice}`);
  await page.waitForFunction(() => getComputedStyle(document.getElementById('story')).display === 'none', { timeout: LOADING_MILLISECONDS });
  await page.close();
}

try {
  await Promise.all([...SCREENS.map(readsWell), staysStill()]);
  await flickersWhileBusy();
  await endsWithTheRoom();
  console.log('the loading story is whole, in the middle, true to its font, and ends with the white room');
} catch (error) {
  console.error(`[failed] ${error.message}`);
  process.exitCode = 1;
} finally {
  server.closeAllConnections();
  server.close();
  await browser.close();
}
