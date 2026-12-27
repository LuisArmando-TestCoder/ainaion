/** @central Opens the real page and fails unless every way of the gallery finds its outlook on the planet, and every place of Voluna, once chosen in the menu, is offered as a way with a portal to it: npm run verify:ways-lead */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { FOUND_LANDS, FOUND_WAYS } from '../src/app/ways.ts';

const LOADING_MILLISECONDS = 600000;
const STANDS_SECONDS = 1;
const onVoluna = FOUND_WAYS.filter((way) => FOUND_LANDS[way].planet === 'voluna');
const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
const isHere = await page.evaluate((places) => places.filter((name) => document.querySelector(`#menu [data-place="${name}"]`)), onVoluna);
const toNowhere = await page.evaluate(() => window.ainaion.waysToNowhere());
await page.evaluate(async () => {
  window.ainaion.givePortals();
  await window.ainaion.roots().open();
});
await page.waitForFunction(() => window.ainaion.caves() && window.ainaion.roots().isOpen, { timeout: LOADING_MILLISECONDS });
for (const place of isHere) {
  await page.evaluate((name) => document.querySelector(`#menu [data-place="${name}"]`).click(), place);
  await page.evaluate((seconds) => window.ainaion.advance(seconds), STANDS_SECONDS);
}
const ready = await page.evaluate(() => [...window.ainaion.state().portals.ready]);
const problems = [
  ...toNowhere.map((way) => `"${way}" has no outlook on its planet`),
  ...isHere.filter((way) => !ready.includes(way)).map((way) => `"${way}" was visited and is not offered`),
];
console.log(problems.length ? `FAIL\n  ${problems.join('\n  ')}` : `ok ${FOUND_WAYS.length} ways lead somewhere, and all of ${isHere.join(', ')} are offered once visited; absent from this world: ${onVoluna.filter((way) => !isHere.includes(way)).join(', ') || 'none'}`);
await browser.close();
server.closeAllConnections();
server.close();
process.exitCode = problems.length ? 1 : 0;
