/** @central Fails when two pieces of text on the page share a spot, when one leaves the window, when a slide of the menu does not fit it whole, or when an entry has no picture, a tiny one, one that is cut or one that lies over something else, or when the first slide covers the standing figure. The page is laid out in a real browser with its pictures but without the world, at many window sizes, with the longest numbers it can show. */
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { mkdir, readFile } from 'node:fs/promises';
import { speedLines } from '../src/app/readout.ts';
import { browserArgs, browserPath } from './browser-path.mjs';
import { lineModels } from './line-models.mjs';

const SIZES = [[320, 568], [390, 844], [568, 320], [640, 480], [712, 596], [844, 390], [936, 783], [1024, 768], [1280, 720], [1424, 1192], [1920, 1080], [2560, 1440]];
const DEAREST_PARTS = 6;
const SLACK = 1;
const BROWSERS = 4;
const READYING_PAINTS = 40;
const SETTLING_FRAMES = 4;
const LEAST_PIECES = 4;
const LEAST_PICTURE = 44;
const LEAST_SWITCHER = 20;
const FIGURE_STANDS = { left: -0.1, right: 0.02, top: 0.405, bottom: 0.79 };
const PICTURES = process.argv[2];

const parts = [...new Set([...(await readFile('src/engine/gpu/view-pipeline.ts', 'utf8')).matchAll(/(?:stopwatch\.part|runs)\('([^']+)'/g)].map(([, name]) => name))];
if (parts.length < DEAREST_PARTS) throw new Error('The names of the timed parts were not found in view-pipeline.ts.');
const longest = parts.sort((a, b) => b.length - a.length).slice(0, DEAREST_PARTS);
const speeds = speedLines({ frameSeconds: 0.12, width: 3840, height: 2160, triangles: 12_345_000, stepMilliseconds: 18.8, partCosts: Object.fromEntries(longest.map((name) => [name, 28.8])) }, 0.12);

const { outputFiles } = await build({
  stdin: {
    contents: `import bytes from './assets/line-models.bin';
import { menuPictures } from './src/app/pictures/catalogue.ts';
import { unpackLineModels } from './src/app/pictures/line-models.ts';
import { bindPictures } from './src/app/pictures/live-pictures.ts';
import { bindGrids } from './src/app/pictures/picture-grid.ts';
const { signal } = new AbortController();
const pictures = bindPictures(document, menuPictures(unpackLineModels(bytes)), () => false, signal);
bindGrids(document, signal);
window.paintPictures = () => pictures.paint(1, 15);`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  loader: { '.bin': 'binary' },
  plugins: [lineModels],
  format: 'iife',
  target: 'es2022',
  write: false,
});

async function reportsOf(sizes) {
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

  await page.addScriptTag({ content: outputFiles[0].text });
  const settle = () =>
    page.evaluate(async (frames) => {
      for (let frame = 0; frame < frames; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
      window.paintPictures();
    }, SETTLING_FRAMES);

  const show = (isOpen) =>
    page.evaluate((open) => {
      document.body.dataset.menu = open ? 'open' : 'closed';
      document.querySelector('#open [data-name]').textContent = open ? 'Close' : 'Menu';
    }, isOpen);

  const turnTo = (slide) =>
    page.evaluate((at) => {
      const track = document.querySelector('[data-slides]');
      track.style.scrollSnapType = Number.isInteger(at) ? '' : 'none';
      track.scrollLeft = at * track.clientWidth;
    }, slide);

  const picturesNow = () =>
    page.evaluate(
      (slack, leastPicture, leastSwitcher) => {
        const frame = document.querySelector('[data-slides]').getBoundingClientRect();
        const name = (element) => element.closest('[data-slide], .entries > *, .corner')?.textContent.trim() ?? 'a picture';
        const isIn = (box) => box.right > frame.left + slack && box.left < frame.right - slack;
        const entries = [...document.querySelectorAll('#menu .entries > *, #menu [data-slide], #open')].filter((entry) => !entry.closest('.slide') || isIn(entry.getBoundingClientRect()));
        const pictures = entries.flatMap((entry) => [...entry.querySelectorAll('canvas')]);
        const boxes = pictures.map((canvas) => ({ canvas, box: canvas.getBoundingClientRect() }));
        const words = [...document.querySelectorAll('#menu :is(h1, p, kbd, #clock, [data-speed], [data-status])')].map((element) => ({ canvas: element, box: element.getBoundingClientRect() })).filter(({ canvas, box }) => !canvas.closest('.slide') || isIn(box));
        const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > slack && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > slack;
        return [
          ...entries.filter((entry) => !entry.querySelector('canvas')).map((entry) => `"${name(entry)}" has no picture`),
          ...boxes.filter(({ canvas, box }) => box.width < (canvas.closest('.slide') ? leastPicture : leastSwitcher)).map(({ canvas, box }) => `the picture of "${name(canvas)}" is only ${box.width.toFixed()} wide`),
          ...boxes.filter(({ canvas, box }) => canvas.closest('.slide') && (box.left < frame.left - slack || box.right > frame.right + slack || box.top < frame.top - slack || box.bottom > frame.bottom + slack)).map(({ canvas }) => `the picture of "${name(canvas)}" is cut off`),
          ...boxes.filter(({ box }) => box.left < -slack || box.top < -slack || box.right > innerWidth + slack || box.bottom > innerHeight + slack).map(({ canvas }) => `the picture of "${name(canvas)}" leaves the window`),
          ...boxes.filter(({ canvas }) => !canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value > 0)).map(({ canvas }) => `the picture of "${name(canvas)}" is empty`),
          ...boxes.flatMap((one, index) => [...boxes.slice(index + 1), ...words].filter((other) => over(one.box, other.box)).map((other) => `the picture of "${name(one.canvas)}" lies over "${name(other.canvas)}"`)),
        ];
      },
      SLACK,
      LEAST_PICTURE,
      LEAST_SWITCHER,
    );

  const tilesOverFigure = () =>
    page.evaluate(({ left, right, top, bottom }) => {
      const at = { left: innerWidth / 2 + left * innerHeight, right: innerWidth / 2 + right * innerHeight, top: top * innerHeight, bottom: bottom * innerHeight };
      const isOver = (box) => box.right > at.left && box.left < at.right && box.bottom > at.top && box.top < at.bottom;
      return [...document.querySelectorAll('[data-beside="figure"] > *')].filter((tile) => isOver(tile.getBoundingClientRect())).map((tile) => `"${tile.textContent.trim()}" covers the standing figure`);
    }, FIGURE_STANDS);

  const unreadyPictures = () =>
    page.evaluate(
      async (frames, paints) => {
        document.querySelector('[data-slides]').scrollLeft = 0;
        for (let frame = 0; frame < frames; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
        for (let paint = 0; paint < paints; paint++) window.paintPictures();
        return [...document.querySelectorAll('#menu canvas')].filter((canvas) => !canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value > 0)).map((canvas) => `the picture of "${canvas.parentElement.textContent.trim()}" is not ready before its slide comes`);
      },
      SETTLING_FRAMES,
      READYING_PAINTS,
    );

  const wordsNow = () =>
    page.evaluate(
      (slack) => {
        const track = document.querySelector('[data-slides]');
        const frame = track.getBoundingClientRect();
        const words = [...document.querySelectorAll('body *')].flatMap((element) => {
          const isSeen = element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
          const own = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
          if (!isSeen || !own || element.matches('style, script, .slide h2') || getComputedStyle(element).clipPath !== 'none') return [];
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

  const reports = [];
  const slides = await page.$$eval('.slide', (each) => each.length);
  for (const [width, height] of sizes) {
    await page.setViewport({ width, height });
    await show(true);
    const problems = await unreadyPictures();
    let pieces = 0;
    for (let slide = 0; slide < slides; slide++) {
      await turnTo(slide);
      await page.evaluate((at) => document.querySelectorAll('[data-slide]').forEach((name, each) => name.setAttribute('aria-current', String(each === at))), slide);
      await settle();
      if (slide === 0) problems.push(...(await tilesOverFigure()));
      problems.push(...(await picturesNow()));
      const { count, shared, cut } = await wordsNow();
      pieces += count;
      problems.push(...shared, ...cut);
      if (count < LEAST_PIECES) problems.push(`slide ${slide + 1} shows hardly any names`);
      if (PICTURES) await page.screenshot({ path: `${PICTURES}/${width}x${height}-${slide + 1}.png` });
      if (slide === slides - 1) continue;
      await turnTo(slide + 0.5);
      problems.push(...(await wordsNow()).shared);
    }
    await show(false);
    const closed = await wordsNow();
    problems.push(...closed.shared, ...closed.cut);
    reports.push(`${problems.length ? 'FAIL' : 'ok'} menu at ${width} x ${height}, ${slides} slides, ${pieces} pieces of text${[...new Set(problems)].map((problem) => `\n  ${problem}`).join('')}`);
  }
  await browser.close();
  return reports;
}

if (PICTURES) await mkdir(PICTURES, { recursive: true });
const shares = Array.from({ length: BROWSERS }, (_, share) => SIZES.filter((_size, index) => index % BROWSERS === share));
const reports = (await Promise.all(shares.map(reportsOf))).flat();
reports.forEach((report) => console.log(report));
process.exit(reports.some((report) => report.startsWith('FAIL')) ? 1 : 0);
