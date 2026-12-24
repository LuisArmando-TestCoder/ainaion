import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const SIZES = [[320, 568], [360, 740], [390, 844], [430, 932], [568, 320], [667, 375], [844, 390], [768, 1024], [936, 780], [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [2560, 1080]];
const PAGES = ['molecule', 'atoms', 'pairs', 'shelf', 'method'];
const LEAST = { target: 24, letter: 11, pictureWide: 110, pictureTall: 130 };
const TITLES = { molecule: '[data-part="name"] h1', pairs: '[data-part="pair"] h2', shelf: '.shelved h2' };
const LONG_NAME = '1-Amino-3-{2-[amino(oxo)methyl]diazenyl}-2-formyl-1,3-dioxopropan-2-yl 2-(4-methylidenecyclohexa-2,5-dien-1-ylidene)propanoate';

const html = await readFile('dist/laboratory.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 120000 });
const page = await browser.newPage();
const failures = [];
page.on('pageerror', (error) => failures.push(`page error: ${error.message}`));
await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'gpu', { value: undefined }));
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.laboratory?.bench.picture().reading?.isComplete, { timeout: 30000 });
await page.evaluate(() => {
  document.querySelector('.lab').removeAttribute('data-alone');
  document.querySelector('.lab-close').hidden = false;
  const { bench } = window.laboratory;
  bench.make();
  for (const kind of ['C', 'N', 'S', 'Fe']) bench.change(kind, 1);
});
await page.waitForFunction(() => window.laboratory.bench.picture().reading?.isComplete, { timeout: 60000 });
await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

const breaksOn = (name, least, longName, title) => {
  const lab = document.querySelector('.lab');
  const room = document.querySelector(`[data-page="${name}"]`);
  const sheet = room.querySelector('.sheet');
  const broken = new Set();
  if (title) room.querySelector(title).replaceChildren(longName);
  if (name === 'molecule') {
    const heading = room.querySelector(title);
    heading.dataset.length = 'endless';
    const sizeOf = (element) => parseFloat(getComputedStyle(element).fontSize);
    if (sizeOf(heading) > 0.6 * sizeOf(heading.closest('.title'))) broken.add('a very long name is written as large as a short one');
  }
  const clipped = (element, rect) => {
    let { left, top, right, bottom } = rect;
    for (let holder = element.parentElement; holder && holder !== lab; holder = holder.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(holder);
      const edge = holder.getBoundingClientRect();
      if (overflowX !== 'visible') [left, right] = [Math.max(left, edge.left), Math.min(right, edge.right)];
      if (overflowY !== 'visible') [top, bottom] = [Math.max(top, edge.top), Math.min(bottom, edge.bottom)];
    }
    return { left, top, right, bottom };
  };
  const wordsIn = (part) => {
    const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
    const words = [];
    while (walker.nextNode()) {
      const { currentNode } = walker;
      const holder = currentNode.parentElement;
      if (!currentNode.data.trim() || holder.closest('svg, option, select, [hidden]') || !holder.checkVisibility()) continue;
      const range = document.createRange();
      range.selectNodeContents(currentNode);
      for (const rect of range.getClientRects()) if (rect.width > 1) words.push({ text: currentNode.data.trim().slice(0, 28), holder, whole: rect, seen: clipped(holder, rect) });
    }
    return words;
  };
  const header = [...lab.querySelectorAll('.lab-close, .slide-names')].flatMap(wordsIn);
  const scrollers = [sheet, ...sheet.querySelectorAll('.molecule-text, .molecule-made, .molecule-recipe')].filter((each) => each.scrollHeight > each.clientHeight + 1);
  const edge = room.getBoundingClientRect();
  for (const share of [0, 0.5, 1]) {
    for (const scroller of scrollers) scroller.scrollTop = share * (scroller.scrollHeight - scroller.clientHeight);
    const words = [...header, ...wordsIn(sheet)];
    for (const { text, holder, whole } of words) {
      if (parseFloat(getComputedStyle(holder).fontSize) < least.letter && !holder.closest('sup, sub')) broken.add(`"${text}" is too small to read`);
      if (!holder.closest('.strip') && (whole.left < edge.left - 1 || whole.right > edge.right + 1)) broken.add(`"${text}" leaves the window`);
    }
    const shown = words.filter(({ seen }) => seen.right - seen.left > 1 && seen.bottom - seen.top > 1);
    shown.forEach((a, index) => {
      for (const b of shown.slice(index + 1)) {
        const wide = Math.min(a.seen.right, b.seen.right) - Math.max(a.seen.left, b.seen.left);
        const tall = Math.min(a.seen.bottom, b.seen.bottom) - Math.max(a.seen.top, b.seen.top);
        const isStacked = tall < 0.34 * Math.min(a.whole.height, b.whole.height);
        if (wide > 1.5 && !isStacked) broken.add(`"${a.text}" runs over "${b.text}"`);
      }
    });
  }
  for (const each of [sheet, ...sheet.querySelectorAll('.molecule-text, .molecule-made, .molecule-recipe, .table-room')]) if (each.scrollWidth > each.clientWidth + 1) broken.add(`${each.className} is ${each.scrollWidth - each.clientWidth}px wider than its place`);
  for (const button of [...sheet.querySelectorAll('button, select, input')]) {
    const { width, height } = button.getBoundingClientRect();
    if (button.checkVisibility() && (width < least.target || height < least.target)) broken.add(`${button.textContent.trim().slice(0, 20) || button.id} is ${Math.round(width)} by ${Math.round(height)}, too small to tap`);
  }
  if (name === 'molecule') {
    const { width, height } = sheet.querySelector('.molecule-picture').getBoundingClientRect();
    if (width < least.pictureWide || height < least.pictureTall) broken.add(`the molecule has only ${Math.round(width)} by ${Math.round(height)}`);
  }
  return [...broken];
};

for (const [width, height] of SIZES) {
  await page.setViewport({ width, height });
  for (const name of PAGES) {
    await page.evaluate((next) => window.laboratory.goTo(next), name);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    if (TITLES[name]) await page.waitForSelector(TITLES[name], { timeout: 30000 });
    const broken = await page.evaluate(breaksOn, name, LEAST, LONG_NAME, TITLES[name]);
    failures.push(...broken.map((each) => `${width}x${height} ${name}: ${each}`));
  }
}
await browser.close();
server.close();
console.log(failures.length ? failures.join('\n') : `ok ${PAGES.length} pages at ${SIZES.length} window sizes`);
if (failures.length) process.exit(1);
