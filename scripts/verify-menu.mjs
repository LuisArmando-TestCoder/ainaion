/** @central Fails when two pieces of text on the page share a spot, when one leaves the window, or when a slide of the menu does not fit it whole. The page is laid out in a real browser without its script, at many window sizes, with the longest numbers it can show. */
import puppeteer from 'puppeteer-core';
import { mkdir, readFile } from 'node:fs/promises';
import { speedLines } from '../src/app/readout.ts';
import { browserArgs, browserPath } from './browser-path.mjs';

const SIZES = [[320, 568], [390, 844], [568, 320], [640, 480], [712, 596], [844, 390], [936, 783], [1024, 768], [1280, 720], [1424, 1192], [1920, 1080], [2560, 1440]];
const DEAREST_PARTS = 6;
const SLACK = 1;
const LEAST_WORDS = 12;
const PICTURES = process.argv[2];

const parts = [...new Set([...(await readFile('src/engine/gpu/view-pipeline.ts', 'utf8')).matchAll(/(?:stopwatch\.part|runs)\('([^']+)'/g)].map(([, name]) => name))];
if (parts.length < DEAREST_PARTS) throw new Error('The names of the timed parts were not found in view-pipeline.ts.');
const longest = parts.sort((a, b) => b.length - a.length).slice(0, DEAREST_PARTS);
const speeds = speedLines({ frameSeconds: 0.12, width: 3840, height: 2160, triangles: 12_345_000, stepMilliseconds: 18.8, partCosts: Object.fromEntries(longest.map((name) => [name, 28.8])) }, 0.12);

const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs });
const page = await browser.newPage();
await page.setContent((await readFile('dist/index.html', 'utf8')).replace(/<script type="module">[\s\S]*<\/script>/, ''));
await page.evaluate((lines) => {
  document.body.dataset.state = 'running';
  const rows = ([first, ...rest]) => [first, ...rest.map((line) => Object.assign(document.createElement('small'), { textContent: line }))];
  document.getElementById('clock').replaceChildren(...rows(['23:59', 'Day 100']));
  for (const element of document.querySelectorAll('#stats, [data-speed]')) element.replaceChildren(...rows(lines));
  document.getElementById('stats').toggleAttribute('data-pinned', true);
  document.querySelector('[data-status]').textContent = 'None within reach';
}, speeds);
await page.addStyleTag({ content: '* { transition: none !important; }' });

const show = (isOpen) =>
  page.evaluate((open) => {
    document.body.dataset.menu = open ? 'open' : 'closed';
    document.getElementById('open').textContent = open ? 'Close' : 'Menu';
  }, isOpen);

const turnTo = (slide) =>
  page.evaluate((at) => {
    const track = document.querySelector('[data-slides]');
    track.style.scrollSnapType = Number.isInteger(at) ? '' : 'none';
    track.scrollLeft = at * track.clientWidth;
  }, slide);

const wordsNow = () =>
  page.evaluate(
    (slack) => {
      const track = document.querySelector('[data-slides]');
      const frame = track.getBoundingClientRect();
      const words = [...document.querySelectorAll('body *')].flatMap((element) => {
        const isSeen = element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
        const own = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        if (!isSeen || !own || element.matches('style, script') || getComputedStyle(element).clipPath !== 'none') return [];
        const range = document.createRange();
        range.selectNodeContents(own);
        const { left, right, top, bottom } = (element.children.length ? range : element).getBoundingClientRect();
        if (!track.contains(element)) return [{ name: own.textContent.trim(), left, right, top, bottom, isCut: left < -slack || top < -slack || right > innerWidth + slack || bottom > innerHeight + slack }];
        const kept = { left: Math.max(left, frame.left), right: Math.min(right, frame.right), top: Math.max(top, frame.top), bottom: Math.min(bottom, frame.bottom) };
        const isCut = left < frame.left - slack || right > frame.right + slack || top < frame.top - slack || bottom > frame.bottom + slack;
        return kept.right - kept.left > slack && kept.bottom > kept.top ? [{ name: own.textContent.trim(), ...kept, isCut }] : [];
      });
      const shared = words.flatMap((one, index) => words.slice(index + 1).filter((other) => Math.min(one.right, other.right) - Math.max(one.left, other.left) > slack && Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > slack).map((other) => `"${one.name}" lies over "${other.name}"`));
      return { count: words.length, shared, cut: words.filter(({ isCut }) => isCut).map(({ name }) => `"${name}" is cut off`) };
    },
    SLACK,
  );

if (PICTURES) await mkdir(PICTURES, { recursive: true });
const slides = await page.$$eval('.slide', (each) => each.length);
let failed = false;
for (const [width, height] of SIZES) {
  await page.setViewport({ width, height });
  await show(true);
  const problems = [];
  let pieces = 0;
  for (let slide = 0; slide < slides; slide++) {
    await turnTo(slide);
    const { count, shared, cut } = await wordsNow();
    pieces += count;
    problems.push(...shared, ...cut);
    if (count < LEAST_WORDS) problems.push(`slide ${slide + 1} shows hardly any words`);
    if (PICTURES) await page.screenshot({ path: `${PICTURES}/${width}x${height}-${slide + 1}.png` });
    if (slide === slides - 1) continue;
    await turnTo(slide + 0.5);
    problems.push(...(await wordsNow()).shared);
  }
  await show(false);
  const closed = await wordsNow();
  problems.push(...closed.shared, ...closed.cut);
  failed ||= problems.length > 0;
  console.log(`${problems.length ? 'FAIL' : 'ok'} menu at ${width} x ${height}, ${slides} slides, ${pieces} pieces of text${[...new Set(problems)].map((problem) => `\n  ${problem}`).join('')}`);
}
await browser.close();
process.exit(failed ? 1 : 0);
