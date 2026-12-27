/** @central Fails when two pieces of text on the page share a spot, when one leaves the window, when a slide of the menu does not fit it whole, or when an entry has no picture, a tiny one, one that is cut or one that lies over something else, when the first slide covers the standing figure or shows the switch between the two bodies too small to be noticed, or when what is inside a piece of glass does not lie in its middle. The page is laid out in a real browser with its pictures but without the world, at many window sizes, with the longest numbers it can show. A picture may lean while flakes fall or oars swing through it, so it counts as off the middle only when it is so at every moment looked at. */
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { mkdir, readFile } from 'node:fs/promises';
import { PLANET_NAMES } from '../src/app/planets.ts';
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
const LEAST_TALL = 24;
const LEAST_SWITCHER = 20;
const LEAST_BODY_SWITCH = { share: 0.055, pixels: 20 };
const FIGURE_STANDS = { left: -0.1, right: 0.02, top: 0.405, bottom: 0.79 };
const CENTRED = { brightest: 90, pixels: 2.5, share: 0.035, dockShare: 0.11, leastTall: 0.36 };
const MOMENTS = 5;
const PICTURES = process.argv[2];

const parts = [...new Set([...(await readFile('src/engine/gpu/view-pipeline.ts', 'utf8')).matchAll(/(?:stopwatch\.part|runs)\('([^']+)'/g)].map(([, name]) => name))];
if (parts.length < DEAREST_PARTS) throw new Error('The names of the timed parts were not found in view-pipeline.ts.');
const longest = parts.sort((a, b) => b.length - a.length).slice(0, DEAREST_PARTS);
const speeds = speedLines({ frameSeconds: 0.12, width: 3840, height: 2160, triangles: 12_345_000, stepMilliseconds: 18.8, partCosts: Object.fromEntries(longest.map((name) => [name, 28.8])) }, 0.12);

const { outputFiles } = await build({
  stdin: {
    contents: `import bytes from './assets/line-models.bin';
import { menuPictures } from './src/app/pictures/catalogue.ts';
import { showPlanet } from './src/app/planet-switch.ts';
import { unpackLineModels } from './src/app/pictures/line-models.ts';
import { bindPictures } from './src/app/pictures/live-pictures.ts';
import { bindGrids } from './src/app/pictures/picture-grid.ts';
const { signal } = new AbortController();
const pictures = bindPictures(document, menuPictures(unpackLineModels(bytes)), () => false, signal);
const grids = bindGrids(document, signal);
window.showPlanet = (planet) => {
  showPlanet(document, planet);
  grids.refit();
};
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
    document.getElementById('clock').replaceChildren(...rows(['23:59', 'Die 100']));
    for (const element of document.querySelectorAll('#stats, [data-speed]')) element.replaceChildren(...rows(lines));
    document.getElementById('stats').toggleAttribute('data-pinned', true);
    document.querySelector('[data-status]').textContent = 'Nulle in le vicinitate';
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
    }, isOpen);

  const turnTo = (slide) =>
    page.evaluate((at) => {
      const track = document.querySelector('[data-slides]');
      track.style.scrollSnapType = Number.isInteger(at) ? '' : 'none';
      track.scrollLeft = at * track.clientWidth;
    }, slide);

  const picturesNow = () =>
    page.evaluate(
      (slack, leastPicture, leastSwitcher, leastTall) => {
        const frame = document.querySelector('[data-slides]').getBoundingClientRect();
        const name = (element) => element.closest('[data-slide], .entries > *, .corner')?.textContent.trim() ?? 'a picture';
        const isIn = (box) => box.right > frame.left + slack && box.left < frame.right - slack;
        const entries = [...document.querySelectorAll('#menu .entries > *, #menu [data-slide], #sky')].filter((entry) => !entry.closest('[hidden]') && (!entry.closest('.slide') || isIn(entry.getBoundingClientRect())));
        const pictures = entries.flatMap((entry) => [...entry.querySelectorAll('canvas')]);
        const boxes = pictures.map((canvas) => ({ canvas, box: canvas.getBoundingClientRect() }));
        const words = [...document.querySelectorAll('#menu :is(h1, p, kbd, #clock, [data-speed], [data-status])')].map((element) => ({ canvas: element, box: element.getBoundingClientRect() })).filter(({ canvas, box }) => !canvas.closest('.slide') || isIn(box));
        const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > slack && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > slack;
        return [
          ...entries.filter((entry) => !entry.querySelector('canvas')).map((entry) => `"${name(entry)}" has no picture`),
          ...boxes.filter(({ canvas, box }) => box.width < (canvas.closest('.slide') ? leastPicture : leastSwitcher)).map(({ canvas, box }) => `the picture of "${name(canvas)}" is only ${box.width.toFixed()} wide`),
          ...boxes.filter(({ canvas, box }) => canvas.closest('.slide') && box.height < leastTall).map(({ canvas, box }) => `the picture of "${name(canvas)}" is only ${box.height.toFixed()} tall`),
          ...boxes.filter(({ canvas, box }) => canvas.closest('.slide') && (box.left < frame.left - slack || box.right > frame.right + slack || box.top < frame.top - slack || box.bottom > frame.bottom + slack)).map(({ canvas }) => `the picture of "${name(canvas)}" is cut off`),
          ...boxes.filter(({ box }) => box.left < -slack || box.top < -slack || box.right > innerWidth + slack || box.bottom > innerHeight + slack).map(({ canvas }) => `the picture of "${name(canvas)}" leaves the window`),
          ...boxes.filter(({ canvas }) => !canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value > 0)).map(({ canvas }) => `the picture of "${name(canvas)}" is empty`),
          ...boxes.flatMap((one, index) => [...boxes.slice(index + 1), ...words].filter((other) => over(one.box, other.box)).map((other) => `the picture of "${name(one.canvas)}" lies over "${name(other.canvas)}"`)),
        ];
      },
      SLACK,
      LEAST_PICTURE,
      LEAST_SWITCHER,
      LEAST_TALL,
    );

  const tilesOverFigure = () =>
    page.evaluate(({ left, right, top, bottom }) => {
      const at = { left: innerWidth / 2 + left * innerHeight, right: innerWidth / 2 + right * innerHeight, top: top * innerHeight, bottom: bottom * innerHeight };
      const isOver = (box) => box.right > at.left && box.left < at.right && box.bottom > at.top && box.top < at.bottom;
      return [...document.querySelectorAll('[data-beside="figure"] > *')].filter((tile) => isOver(tile.getBoundingClientRect())).map((tile) => `"${tile.textContent.trim()}" covers the standing figure`);
    }, FIGURE_STANDS);

  const smallBodySwitches = () =>
    page.evaluate(({ share, pixels }) => {
      const least = Math.max(pixels, share * innerHeight);
      return [...document.querySelectorAll('#menu [data-body]')].filter((button) => button.getBoundingClientRect().height < least).map((button) => `the switch to "${button.textContent.trim()}" is only ${button.getBoundingClientRect().height.toFixed()} tall and easily missed`);
    }, LEAST_BODY_SWITCH);

  const measuresNow = async () => {
    await page.evaluate(() => {
      const status = document.querySelector('[data-status]');
      [status.dataset.kept, status.textContent] = [status.textContent, ''];
    });
    const shot = await page.screenshot({ encoding: 'base64' });
    return page.evaluate(
      async (picture, { brightest, pixels, share, dockShare }) => {
        const status = document.querySelector('[data-status]');
        status.textContent = status.dataset.kept;
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob());
        const pen = new OffscreenCanvas(image.width, image.height).getContext('2d');
        pen.drawImage(image, 0, 0);
        const { data, width } = pen.getImageData(0, 0, image.width, image.height);
        const inkIn = ({ left, right, top, bottom }) => {
          const ink = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
          for (let y = Math.max(0, Math.round(top)); y < Math.min(image.height, Math.round(bottom)); y++)
            for (let x = Math.max(0, Math.round(left)); x < Math.min(width, Math.round(right)); x++)
              if (data[(y * width + x) * 4] > brightest) Object.assign(ink, { left: Math.min(ink.left, x), right: Math.max(ink.right, x + 1), top: Math.min(ink.top, y), bottom: Math.max(ink.bottom, y + 1) });
          return ink;
        };
        const measures = [];
        const pixelRow = 1;
        const compare = (what, before, after, size, slack = share) => {
          measures.push({ what, before, after, allowed: Math.max(pixels, slack * size) });
        };
        const frame = document.querySelector('[data-slides]').getBoundingClientRect();
        const tiles = [...document.querySelectorAll('.entries > :not([hidden])')].filter((tile) => {
          const { left, right } = tile.getBoundingClientRect();
          return left >= frame.left - 1 && right <= frame.right + 1;
        });
        for (const tile of tiles) {
          const [box, place] = [tile, tile.querySelector('canvas')].map((element) => element.getBoundingClientRect());
          const name = tile.textContent.trim() || 'the speedometer';
          const drawn = inkIn(place);
          compare(`the picture of "${name}", side to side,`, drawn.left - box.left, box.right - drawn.right, box.width);
          measures.push({ what: `the picture of "${name}"`, fills: (drawn.bottom - drawn.top) / place.height });
          const words = tile.textContent.trim() ? inkIn({ left: box.left, right: box.right, top: Math.ceil(place.bottom) + pixelRow, bottom: box.bottom }) : { left: box.left, right: box.right, top: box.bottom, bottom: box.bottom };
          compare(`the picture of "${name}", between the top and its name,`, drawn.top - box.top, words.top - drawn.bottom, box.height);
          compare(`the name "${name}"`, words.left - box.left, box.right - words.right, box.width);
          if (tile.textContent.trim()) compare(`"${name}" as a whole`, place.top + 0.04 * place.height - box.top, box.bottom - words.bottom, box.height);
        }
        for (const pill of document.querySelectorAll('#sky, .slide .spread p span')) {
          const box = pill.getBoundingClientRect();
          if (box.left < frame.left - 1 && pill.closest('.slide') || box.right > innerWidth || box.left < 0) continue;
          const ink = inkIn(box);
          compare(`"${pill.textContent.trim()}", side to side,`, ink.left - box.left, box.right - ink.right, box.width);
          compare(`"${pill.textContent.trim()}", up and down,`, ink.top - box.top, box.bottom - ink.bottom, box.height);
        }
        const dock = document.querySelector('.slide-names').getBoundingClientRect();
        for (const button of document.querySelectorAll('[data-slide]:not([hidden])')) {
          const { left, right } = button.getBoundingClientRect();
          const ink = inkIn({ left, right, top: dock.top, bottom: dock.bottom });
          compare(`"${button.textContent}" in the row of slides`, ink.top - dock.top, dock.bottom - ink.bottom, dock.height, dockShare);
        }
        return measures;
      },
      shot,
      CENTRED,
    );
  };

  const offCentre = async () => {
    const seen = new Map();
    for (let moment = 0; moment < MOMENTS; moment++) {
      if (moment > 0) await page.evaluate(() => window.paintPictures());
      for (const measure of await measuresNow()) seen.set(`${measure.what}${'fills' in measure}`, [...(seen.get(`${measure.what}${'fills' in measure}`) ?? []), measure]);
    }
    return [...seen.values()].flatMap((each) => {
      const [{ what, allowed }] = each;
      if (allowed === undefined) {
        const fills = Math.max(...each.map((one) => one.fills));
        return fills < CENTRED.leastTall ? [`${what} fills only ${fills.toFixed(2)} of its height`] : [];
      }
      const off = each.map(({ before, after }) => (before - after) / 2).reduce((least, one) => (Math.abs(one) < Math.abs(least) ? one : least));
      return Math.abs(off) <= allowed ? [] : [`${what} lies ${off.toFixed(1)} off the middle`];
    });
  };

  const unreadyPictures = () =>
    page.evaluate(
      async (frames, paints) => {
        document.querySelector('[data-slides]').scrollLeft = 0;
        for (let frame = 0; frame < frames; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
        for (let paint = 0; paint < paints; paint++) window.paintPictures();
        return [...document.querySelectorAll('#menu canvas')].filter((canvas) => !canvas.closest('[hidden]') && !canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value > 0)).map((canvas) => `the picture of "${canvas.parentElement.textContent.trim()}" is not ready before its slide comes`);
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
  for (const [width, height, planet] of sizes.flatMap(([wide, high]) => PLANET_NAMES.map((name) => [wide, high, name]))) {
    await page.setViewport({ width, height });
    await show(true);
    await page.evaluate((name) => window.showPlanet(name), planet);
    const slides = await page.$$eval('.slide:not([hidden])', (each) => each.length);
    const problems = await unreadyPictures();
    let pieces = 0;
    for (let slide = 0; slide < slides; slide++) {
      await turnTo(slide);
      await page.evaluate((at) => document.querySelectorAll('[data-slide]:not([hidden])').forEach((name, each) => name.setAttribute('aria-current', String(each === at))), slide);
      await settle();
      if (slide === 0) problems.push(...(await tilesOverFigure()), ...(await smallBodySwitches()));
      problems.push(...(await picturesNow()), ...(await offCentre()));
      const { count, shared, cut } = await wordsNow();
      pieces += count;
      problems.push(...shared, ...cut);
      if (count < LEAST_PIECES) problems.push(`slide ${slide + 1} shows hardly any names`);
      if (PICTURES) await page.screenshot({ path: `${PICTURES}/${width}x${height}-${planet}-${slide + 1}.png` });
      if (slide === slides - 1) continue;
      await turnTo(slide + 0.5);
      problems.push(...(await wordsNow()).shared);
    }
    await show(false);
    const closed = await wordsNow();
    problems.push(...closed.shared, ...closed.cut);
    reports.push(`${problems.length ? 'FAIL' : 'ok'} menu of ${planet} at ${width} x ${height}, ${slides} slides, ${pieces} pieces of text${[...new Set(problems)].map((problem) => `\n  ${problem}`).join('')}`);
  }
  await browser.close();
  return reports;
}

if (PICTURES) await mkdir(PICTURES, { recursive: true });
const shares = Array.from({ length: BROWSERS }, (_, share) => SIZES.filter((_size, index) => index % BROWSERS === share));
const reports = (await Promise.all(shares.map(reportsOf))).flat();
reports.forEach((report) => console.log(report));
process.exit(reports.some((report) => report.startsWith('FAIL')) ? 1 : 0);
