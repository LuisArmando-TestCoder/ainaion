/** @central Fails when anything in the laboratory but its gallery scrolls, is cut off, runs over something else or is too small to read or tap, on any slide of any page, at many window sizes. Everything that does not fit must have gone to a further slide by itself, and each slide must show its number. */
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const SIZES = [[320, 568], [360, 740], [390, 844], [430, 932], [568, 320], [667, 375], [844, 390], [768, 1024], [936, 780], [1240, 1035], [1024, 768], [1280, 720], [1440, 900], [1474, 1232], [1920, 1080], [2560, 1080]];
const PAGES = ['molecule', 'atoms', 'pairs', 'shelf', 'method'];
const LEAST = { target: 24, letter: 11, pictureWide: 110, pictureTall: 130 };
const RICH_MIX = { C: 11, H: 12, N: 4, O: 5, S: 2 };
const LONG_NAME_LETTERS = 60;
const READY = { pairs: '[data-part="pair"] h2', shelf: '.shelved h2' };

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
await page.evaluate((mix) => {
  document.querySelector('.lab-close').hidden = false;
  const { bench } = window.laboratory;
  bench.make();
  bench.fill(mix);
}, RICH_MIX);
await page.waitForFunction(() => window.laboratory.bench.picture().reading?.isComplete, { timeout: 60000 });
const longest = await page.evaluate(() => {
  const { bench } = window.laboratory;
  bench.make();
  return bench.picture().products[0].name.text;
});
if (longest.length < LONG_NAME_LETTERS) failures.push(`"${longest}" is too short to try a long name with`);

const breaksOn = (name, slide, slides, least) => {
  const lab = document.querySelector('.lab');
  const room = lab.querySelector(`[data-page="${name}"]`);
  const sheet = room.querySelector('.sheet');
  const broken = new Set();
  const edge = lab.getBoundingClientRect();
  const { top: ceiling, bottom: floor } = sheet.getBoundingClientRect();
  const isHere = ({ left, right }) => right > edge.left + 1 && left < edge.right - 1;
  const picker = sheet.querySelector('.picker');
  const isPicked = (part, { left, right, top, bottom }) => {
    const gallery = part.closest('.gallery')?.getBoundingClientRect();
    if (gallery && (top < gallery.top || bottom > gallery.bottom)) return false;
    if (!picker?.contains(part)) return true;
    const track = picker.getBoundingClientRect();
    return right > track.left + 2 && left < track.right - 2;
  };
  const wordsIn = (part) => {
    const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
    const words = [];
    while (walker.nextNode()) {
      const { currentNode } = walker;
      const holder = currentNode.parentElement;
      if (!currentNode.data.trim() || holder.closest('svg, option, select, [hidden]') || !holder.checkVisibility({ opacityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(currentNode);
      for (const rect of range.getClientRects()) if (rect.width > 1 && isHere(rect) && isPicked(holder, rect)) words.push({ text: currentNode.data.trim().slice(0, 28), holder, rect });
    }
    return words;
  };
  for (const each of lab.querySelectorAll('*')) {
    const { overflowX, overflowY } = getComputedStyle(each);
    if (!each.matches('.slides, .gallery') && [overflowX, overflowY].some((overflow) => overflow === 'auto' || overflow === 'scroll')) broken.add(`${each.className || each.tagName} can scroll`);
  }
  if (Math.abs(room.getBoundingClientRect().left + slide * edge.width) > 1) broken.add('the slide does not stand still in the window');
  if (lab.querySelector('[data-part="count"]').textContent !== `${slide + 1} de ${slides}`) broken.add(`the number reads "${lab.querySelector('[data-part="count"]').textContent}"`);
  if (lab.querySelectorAll('.lab-count [data-passed]').length !== slide + 1 || lab.querySelectorAll('.lab-count i').length !== slides) broken.add('the progress line does not match the number');
  const words = [...lab.querySelectorAll('.lab-close, .slide-names, .lab-count')].flatMap(wordsIn).concat(wordsIn(sheet));
  if (!wordsIn(sheet).length && ![...sheet.querySelectorAll('.piece svg')].some((drawing) => isHere(drawing.getBoundingClientRect()))) broken.add('the slide is empty');
  for (const { text, holder, rect } of words) {
    if (parseFloat(getComputedStyle(holder).fontSize) * holder.currentCSSZoom < least.letter && !holder.closest('sup, sub')) broken.add(`"${text}" is too small to read`);
    if (rect.left < edge.left - 1 || rect.right > edge.right + 1) broken.add(`"${text}" leaves the window`);
    if (sheet.contains(holder) && (rect.top < ceiling - 6 || rect.bottom > floor + 3)) broken.add(`"${text}" is cut off`);
  }
  words.forEach((a, index) => {
    for (const b of words.slice(index + 1)) {
      const wide = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const tall = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (wide > 1.5 && tall >= 0.34 * Math.min(a.rect.height, b.rect.height)) broken.add(`"${a.text}" runs over "${b.text}"`);
    }
  });
  for (const drawing of sheet.querySelectorAll('.piece svg, .piece .picture, .strip .picture, .molecule-picture')) {
    const rect = drawing.getBoundingClientRect();
    if (isHere(rect) && !drawing.closest('.gallery') && (rect.left < edge.left - 1 || rect.right > edge.right + 1 || rect.top < ceiling - 6 || rect.bottom > floor + 3)) broken.add('a drawing is cut off');
  }
  for (const entry of lab.querySelectorAll('[data-picture], [data-wire]')) {
    const picture = entry.querySelector(':scope > canvas.picture');
    if (!entry.checkVisibility() || !isHere(entry.getBoundingClientRect()) || !isPicked(entry, entry.getBoundingClientRect())) continue;
    const isDrawn = picture?.width && picture.getContext('2d').getImageData(0, 0, picture.width, picture.height).data.some((value) => value > 0);
    if (!isDrawn) broken.add(`"${entry.dataset.picture ?? entry.dataset.wire}" shows no picture`);
  }
  const pieces = [...sheet.querySelectorAll('.piece, .strip, .foot, .molecule-picture')].filter((each) => each.checkVisibility() && each.offsetHeight && getComputedStyle(each).position === 'absolute').map((each) => ({ name: each.textContent.trim().slice(0, 24), rect: each.getBoundingClientRect() })).filter(({ rect }) => isHere(rect));
  pieces.forEach((a, index) => {
    for (const b of pieces.slice(index + 1)) if (Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left) > 1 && Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top) > 1) broken.add(`the piece "${a.name}" lies over "${b.name}"`);
  });
  for (const button of lab.querySelectorAll('.sheet button, .sheet input')) {
    const rect = button.getBoundingClientRect();
    if (button.checkVisibility() && isHere(rect) && isPicked(button, rect) && (rect.width < least.target || rect.height < least.target)) broken.add(`${button.textContent.trim().slice(0, 20) || button.id} is ${Math.round(rect.width)} by ${Math.round(rect.height)}, too small to tap`);
  }
  if (name === 'molecule' && slide === 0) {
    const { width, height } = sheet.querySelector('.molecule-picture').getBoundingClientRect();
    if (width < least.pictureWide || height < least.pictureTall) broken.add(`the molecule has only ${Math.round(width)} by ${Math.round(height)}`);
  }
  return [...broken];
};

const pickerNow = () => {
  const { left, top, width, height } = document.querySelector('.molecule-picture').getBoundingClientRect();
  return { molecule: [left, top, width, height].map(Math.round).join(), page: document.querySelector('[data-part="count"]').textContent, atoms: document.querySelector('[data-part="picked"]').textContent, slides: document.querySelectorAll('.picker > *').length };
};

const frames = (count) =>
  page.evaluate(async (many) => {
    for (let frame = 0; frame < many; frame++) await new Promise(requestAnimationFrame);
  }, count);
const SETTLING_FRAMES = 40;
const PICTURES = process.argv[2];
if (PICTURES) await mkdir(PICTURES, { recursive: true });

async function turnAtoms(where) {
  const before = await page.evaluate(pickerNow);
  for (let slide = 0; slide < before.slides; slide++) {
    const now = await page.evaluate(pickerNow);
    if (now.molecule !== before.molecule || now.page !== before.page) failures.push(`${where} atoms ${slide + 1}: turning the atoms moved the molecule or the page, from ${before.molecule} on ${before.page} to ${now.molecule} on ${now.page}`);
    if (now.atoms !== `${slide + 1} de ${before.slides}`) failures.push(`${where} atoms ${slide + 1} of ${before.slides}: the number reads "${now.atoms}"`);
    const broken = await page.evaluate(breaksOn, 'molecule', 0, Number(before.page.split(' de ')[1]), LEAST);
    failures.push(...broken.map((each) => `${where} atoms ${slide + 1} of ${before.slides}: ${each}`));
    if (PICTURES && slide === 1) await page.screenshot({ path: `${PICTURES}/${where}-more-atoms.png` });
    if (before.slides > 1) await page.click('[data-pick="1"]');
    await frames(3);
  }
  for (let slide = 1; slide < before.slides; slide++) {
    await page.click('[data-pick="-1"]');
    await frames(2);
  }
  return before.slides;
}

let seen = 0;
let turnedAtoms = 0;
for (const [width, height] of SIZES) {
  await page.setViewport({ width, height });
  for (const name of PAGES) {
    await page.evaluate((next) => window.laboratory.goTo(next), name);
    if (READY[name]) await page.waitForSelector(READY[name], { timeout: 30000 });
    await frames(SETTLING_FRAMES);
    const slides = await page.$eval(`[data-page="${name}"]`, (section) => Number(section.dataset.slides ?? 1));
    if (name === 'molecule') turnedAtoms += await turnAtoms(`${width}x${height}`);
    for (let slide = 0; slide < slides; slide++) {
      const broken = await page.evaluate(breaksOn, name, slide, slides, LEAST);
      failures.push(...broken.map((each) => `${width}x${height} ${name} ${slide + 1} of ${slides}: ${each}`));
      if (PICTURES) await page.screenshot({ path: `${PICTURES}/${width}x${height}-${name}-${slide + 1}.png` });
      await page.click('[data-turn="1"]');
      await frames(3);
    }
    seen += slides;
  }
}
await browser.close();
server.closeAllConnections();
server.close();
console.log(failures.length ? failures.join('\n') : `ok ${PAGES.length} pages on ${seen} slides and ${turnedAtoms} slides of atoms at ${SIZES.length} window sizes, nothing scrolls and nothing is cut off`);
if (failures.length) process.exit(1);
