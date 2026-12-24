/** @central Fails when two pieces of text on the page share a spot, when one leaves the window, or when a menu entry cannot be scrolled to. The page is laid out in a real browser without its script, at many window sizes, with the longest numbers it can show. */
import puppeteer from 'puppeteer-core';
import { mkdir, readFile } from 'node:fs/promises';
import { speedLines } from '../src/app/readout.ts';
import { browserArgs, browserPath } from './browser-path.mjs';

const SIZES = [[320, 568], [390, 844], [568, 320], [640, 480], [712, 596], [844, 390], [936, 783], [1024, 768], [1280, 720], [1424, 1192], [1920, 1080], [2560, 1440]];
const DEAREST_PARTS = 6;
const SLACK = 1;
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
}, speeds);
await page.addStyleTag({ content: '* { transition: none !important; }' });

const show = (isOpen) =>
  page.evaluate((open) => {
    document.body.dataset.menu = open ? 'open' : 'closed';
    document.getElementById('open').textContent = open ? 'Close' : 'Menu';
  }, isOpen);

const problemsNow = (scrolledTo) =>
  page.evaluate(
    (share, slack) => {
      const block = document.querySelector('.block');
      block.scrollTop = share * (block.scrollHeight - block.clientHeight);
      const frame = block.getBoundingClientRect();
      const words = [...document.querySelectorAll('body *')].flatMap((element) => {
        const isSeen = element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
        const own = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        if (!isSeen || !own || element.matches('style, script')) return [];
        const range = document.createRange();
        range.selectNodeContents(own);
        const box = (element.children.length ? range : element).getBoundingClientRect();
        const inBlock = block.contains(element);
        const [top, bottom] = inBlock ? [Math.max(box.top, frame.top), Math.min(box.bottom, frame.bottom)] : [box.top, box.bottom];
        const [left, right] = [box.left, box.right];
        return bottom - top > slack ? [{ name: own.textContent.trim(), inBlock, left, right, top, bottom }] : [];
      });
      const shared = words.flatMap((one, index) => words.slice(index + 1).filter((other) => Math.min(one.right, other.right) - Math.max(one.left, other.left) > slack && Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > slack).map((other) => `"${one.name}" lies over "${other.name}"`));
      const lost = words.filter(({ left, right, top, bottom, inBlock }) => left < -slack || top < -slack || right > innerWidth + slack || bottom > innerHeight + slack || (inBlock && right > frame.right + slack)).map(({ name }) => `"${name}" leaves its space`);
      const first = document.querySelector('.title h1').getBoundingClientRect();
      const last = Math.max(...[...document.querySelectorAll('.columns section')].map((section) => section.getBoundingClientRect().bottom));
      const isOpen = document.body.dataset.menu === 'open';
      const unreachable = !isOpen ? [] : [...(share === 0 && first.top < frame.top ? ['the first words cannot be scrolled to'] : []), ...(share === 1 && last > frame.bottom + slack ? ['the last words cannot be scrolled to'] : [])];
      return { count: words.length, problems: [...shared, ...lost, ...unreachable] };
    },
    scrolledTo,
    SLACK,
  );

if (PICTURES) await mkdir(PICTURES, { recursive: true });
let failed = false;
for (const [width, height] of SIZES) {
  await page.setViewport({ width, height });
  await show(true);
  const open = [];
  for (const share of [0, 0.35, 0.7, 1]) open.push(await problemsNow(share));
  await problemsNow(0);
  if (PICTURES) await page.screenshot({ path: `${PICTURES}/menu-${width}x${height}.png` });
  await show(false);
  const seen = [...open, await problemsNow(0)];
  const problems = [...new Set(seen.flatMap((moment) => moment.problems))];
  if (open[0].count < 10) problems.push('hardly any words were found, so nothing was checked');
  failed ||= problems.length > 0;
  console.log(`${problems.length ? 'FAIL' : 'ok'} menu at ${width} x ${height}, ${open[0].count} pieces of text${problems.map((problem) => `\n  ${problem}`).join('')}`);
}
await browser.close();
process.exit(failed ? 1 : 0);
