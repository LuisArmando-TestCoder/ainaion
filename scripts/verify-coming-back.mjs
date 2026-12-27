/** @central Leaves the world in several states, loads the page again in the same browser, and fails unless the visitor goes on exactly where they were and time passes there by itself: coming back takes one step, so what the page writes then must be what it would have written one step after leaving. Only the giants may be a step ahead, because a pause they made to greet the little one is not kept. A damaged record and one from another version must still open the world, and Recomenciar must begin afresh. Opened as a visitor opens it, the page must tell the loading story until the kept world is drawn, on the land and in Voluna, and never show the white room: node scripts/verify-coming-back.mjs [running, running-roots, roots, land, water, space, caves or all] [folder for pictures]. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const [only = 'all', folder] = process.argv.slice(2);
const LOADING_MILLISECONDS = 600000;
const MOVES_WITHIN_MILLISECONDS = 120000;
const NEAR = 1e-3;
const STANDS_WITHIN = 0.6;
const DRIFTS_WITHIN = 5;
const LEAP_IS_OVER_AFTER = 15;
const GIANT_STEP_METRES = 0.2;
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const livePage = `http://127.0.0.1:${server.address().port}/`;
const address = `${livePage}?frozen=life`;
if (folder) await mkdir(folder, { recursive: true });

const pick = (page, place) => page.evaluate((name) => document.querySelector(`#menu [data-place="${name}"]`).click(), place);
const advance = (page, seconds) => page.evaluate((amount) => window.ainaion.advance(amount), seconds);
const hold = async (page, key, seconds) => {
  await page.keyboard.down(key);
  await advance(page, seconds);
  await page.keyboard.up(key);
  await advance(page, 0.1);
};
const recordOf = (page) => page.evaluate(() => {
  window.dispatchEvent(new Event('pagehide'));
  const name = Object.keys(localStorage).find((key) => key.startsWith('ainaion-life-'));
  return name ? JSON.parse(localStorage.getItem(name)) : null;
});

const VISITS = {
  sand: {
    leave: async (page) => {
      await pick(page, 'sand');
      await page.evaluate(() => {
        window.ainaion.befriendLittleGiant();
        document.querySelector('#menu [data-hour="dusk"]:not([data-place])').click();
        document.querySelector('#menu [data-cheat="wind"]').click();
        window.ainaion.lookTo(0.8, 0.1);
      });
      await advance(page, 1);
      await hold(page, 'KeyF', 1.5);
    },
    expects: ({ dug, giants, switches }) => [[dug.length > 0, 'something was dug'], [giants.little === 'friend', 'the little giant is a friend'], [switches.wind, 'the wind is on']],
  },
  boat: {
    leave: async (page) => {
      await pick(page, 'boat');
      await advance(page, 0.5);
      await hold(page, 'KeyB', 0.2);
      await advance(page, 12);
      await hold(page, 'KeyW', 6);
    },
    expects: ({ boats }) => [[boats.aboard !== null, 'the being sits in a boat'], [boats.moved.length > 0, 'the boat has moved']],
  },
  flight: {
    leave: async (page) => {
      await pick(page, 'great-ship');
      await page.evaluate(() => window.ainaion.openInHyperdrive());
      await advance(page, LEAP_IS_OVER_AFTER);
    },
    expects: ({ ship }) => [[ship?.ship?.isSeated, 'the being pilots the ship'], [ship?.ship?.craft.mode === 'flying', 'the ship flies']],
  },
  gallery: {
    leave: async (page) => {
      await pick(page, 'gallery');
      await advance(page, 1);
    },
    expects: () => [],
  },
  roots: {
    leave: async (page) => {
      await page.evaluate(async () => {
        const { up, inward, radius, open } = window.ainaion.roots();
        await open();
        const doorstep = up.map((part, axis) => part * radius + inward[axis] * 4);
        const level = (radius + 0.5) / Math.hypot(...doorstep);
        window.ainaion.perchAt(doorstep.map((part) => part * level), inward);
      });
      await advance(page, 1);
    },
    expects: () => [],
  },
};

const metresBetween = (one, other) => Math.hypot(...one.map((value, axis) => value - other[axis]));

const toleranceOf = (path, value) => (path === '.giants.travelled' ? GIANT_STEP_METRES : NEAR * Math.max(1, Math.abs(value)));

function differences(one, other, path = '') {
  if (typeof one === 'number' && typeof other === 'number') return Math.abs(one - other) <= toleranceOf(path, one) ? [] : [`${path}: ${one} became ${other}`];
  if (one === null || other === null || typeof one !== 'object' || typeof other !== 'object') return one === other ? [] : [`${path}: ${one} became ${other}`];
  return [...new Set([...Object.keys(one), ...Object.keys(other)])].flatMap((name) => differences(one[name], other[name], `${path}.${name}`));
}

const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const failures = [];
async function opened(page) {
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
  if (failure) throw new Error(failure);
}
async function newVisitor() {
  const page = await (await browser.createBrowserContext()).newPage();
  await page.setViewport({ width: 960, height: 540 });
  await page.goto(address);
  await opened(page);
  return page;
}
async function comeBack(page) {
  await page.reload();
  await opened(page);
}
async function picture(page, name) {
  if (!folder) return;
  const data = await page.evaluate(() => window.ainaion.capture(960, 540));
  await writeFile(`${folder}/${name}.png`, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
}
const check = (visit, isSo, what) => {
  console.log(`${isSo ? 'ok' : 'FAIL'} ${visit}: ${what}`);
  if (!isSo) failures.push(`${visit}: ${what}`);
};

const leaveWritten = (page, text) => page.evaluate((written) => {
  const key = Object.keys(localStorage).find((each) => each.startsWith('ainaion-life-'));
  for (const leaving of ['pagehide', 'visibilitychange']) window.addEventListener(leaving, () => localStorage.setItem(key, written));
}, text);

async function visited(page, name) {
  const { leave, expects } = VISITS[name];
  await leave(page);
  const left = await recordOf(page);
  expects(left).forEach(([isSo, what]) => check(name, isSo, `before leaving, ${what}`));
  await picture(page, `${name}-left`);
  await page.evaluate(() => window.ainaion.advance(1 / 60));
  const { being: { at: here, ...before }, ...rest } = await recordOf(page);
  await leaveWritten(page, JSON.stringify(left));
  await comeBack(page);
  const found = await recordOf(page);
  const { at: there, ...after } = found.being;
  const isCarried = left.ship?.ship?.isSeated || left.boats.aboard !== null;
  if (!isCarried) check(name, metresBetween(here, there) < STANDS_WITHIN, `the being stands ${metresBetween(here, there).toFixed(3)} m from where it was`);
  const changed = differences({ ...rest, being: before }, { ...found, being: after });
  check(name, changed.length === 0, changed.length === 0 ? 'everything kept is the same' : changed.slice(0, 5).join('; '));
  await advance(page, 1);
  await picture(page, `${name}-back`);
  const later = await recordOf(page);
  const metres = metresBetween(later.being.at, left.ship?.ship?.isSeated ? later.ship.ship.craft.at : here);
  check(name, metres < DRIFTS_WITHIN, `a second later the being is ${metres.toFixed(2)} m from there`);
}

async function hurt(page, name, text) {
  await leaveWritten(page, text(await recordOf(page)));
  await comeBack(page);
  const found = await recordOf(page);
  await advance(page, 1);
  await opened(page);
  check(name, true, 'the world opens');
  return found;
}

async function restarted(page, fresh) {
  await page.evaluate(() => {
    delete window.ainaion;
    document.querySelector('#menu [data-act="restart"]').click();
  });
  check('restart', await page.evaluate(() => !Object.keys(localStorage).some((key) => key.startsWith('ainaion-life-'))), 'the record is gone');
  await opened(page);
  check('restart', differences(fresh, await recordOf(page)).length === 0, 'the world begins as for a new visitor');
}

const watchForWhiteRoom = (page) => page.evaluateOnNewDocument(() => {
  const look = () => {
    const { story, state } = document.body?.dataset ?? {};
    window.hasSeenWhiteRoom ||= story === 'over' && state === 'loading';
  };
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-story', 'data-state'] });
});

async function goesOnByItself(page, name) {
  await VISITS[name].leave(page);
  await recordOf(page);
  await page.setViewport({ width: 320, height: 180 });
  await watchForWhiteRoom(page);
  await page.goto(livePage);
  const isRunning = page.waitForFunction(() => document.body.dataset.state === 'running' && window.ainaion.state().seconds, { timeout: LOADING_MILLISECONDS });
  const opensAt = await (await isRunning).jsonValue();
  const moves = await page.waitForFunction((from) => window.ainaion.state().seconds > from + 0.5, { timeout: MOVES_WITHIN_MILLISECONDS }, opensAt).then(() => true, () => false);
  check(`running ${name}`, moves, 'time passes in the world by itself once the loading story is over');
  check(`running ${name}`, await page.evaluate(() => window.hasSeenWhiteRoom === false), 'the loading story lasted until the kept world was drawn, without the white room');
}

const ROUTES = {
  roots: (page) => visited(page, 'roots'),
  running: (page) => goesOnByItself(page, 'sand'),
  'running-roots': (page) => goesOnByItself(page, 'roots'),
  land: (page) => visited(page, 'sand'),
  water: async (page, fresh) => {
    await visited(page, 'boat');
    await restarted(page, fresh);
  },
  space: (page) => visited(page, 'flight'),
  caves: async (page, fresh) => {
    await visited(page, 'gallery');
    await hurt(page, 'older', ({ being }) => JSON.stringify({ being, boats: 'none', sanctuaries: [{ risen: 'yes' }], ship: { now: 3 }, boards: [{ index: 999999, at: [0, 1, 0], turn: [0, 0, 0, 1] }], future: true }));
    const found = await hurt(page, 'damaged', () => '{"being":{"at":[0,');
    check('damaged', differences(fresh, found).length === 0, 'it begins as for a new visitor');
  },
};
for (const [name, follow] of Object.entries(ROUTES).filter(([name]) => only === 'all' || only === name)) {
  try {
    const page = await newVisitor();
    await follow(page, await recordOf(page));
    await page.browserContext().close();
  } catch (error) {
    check(name, false, error.message);
  }
}
await browser.close();
server.closeAllConnections();
server.close();
process.exitCode = failures.length > 0 ? 1 : 0;
