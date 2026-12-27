/** @central Fails when any place in the menu refuses the one who picks it. It stands at every place in turn, at each hour, and from there picks every other place: each of them must take the being somewhere on the planet, however far away. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const HOURS = ['dawn', 'noon', 'dusk', 'midnight'];
const STARTS = ['water', 'sand', 'snow', 'rock', 'grass', 'boat', 'garden', 'giant'];
const LOADING_MILLISECONDS = 600000;

const server = createServer(async (_, response) => response.setHeader('content-type', 'text/html').end(await readFile('dist/index.html')));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const page = await browser.newPage();
const failures = new Set();
page.on('pageerror', ({ message }) => failures.add(`page error: ${message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => window.ainaion !== undefined, { timeout: LOADING_MILLISECONDS });
await page.evaluate(() => window.ainaion.roots().open());
await page.waitForFunction(() => window.ainaion.caves() && window.ainaion.roots().isOpen, { timeout: LOADING_MILLISECONDS });
const { places, refused } = await page.evaluate((hours, starts) => {
  const status = document.querySelector('[data-status]');
  const pick = (selector) => document.querySelector(`#menu ${selector}`).click();
  const isRefusedAt = (place) => {
    status.textContent = '';
    pick(`[data-place="${place}"]`);
    return status.textContent !== '';
  };
  const places = [...new Set([...document.querySelectorAll('#menu [data-place]')].map(({ dataset }) => dataset.place))];
  const refused = isRefusedAt('water') || isRefusedAt('great-ship') ? ['great-ship, the first time, from the sea'] : [];
  for (const hour of hours) {
    for (const start of starts) {
      for (const place of places) {
        if (isRefusedAt(start)) refused.push(`${start}, chosen at ${hour}`);
        pick(`[data-hour="${hour}"]:not([data-place])`);
        if (isRefusedAt(place)) refused.push(`${place}, chosen at ${hour} from ${start}`);
      }
    }
  }
  return { places, refused };
}, HOURS, STARTS);
refused.forEach((refusal) => failures.add(`the menu refuses ${refusal}`));
failures.forEach((failure) => console.log(`FAIL ${failure}`));
if (!failures.size) console.log(`ok all ${places.length} places in the menu can be reached from ${STARTS.length} places at ${HOURS.length} hours`);
await browser.close();
server.closeAllConnections();
server.close();
process.exitCode = failures.size ? 1 : 0;
