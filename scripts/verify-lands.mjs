/** @central Fails when a place of the menu leads anywhere but where its name says. It picks every entry of the menu in the real page, twice, as an entry may go round several places, and asks the sign of that place in verify/place-signs.ts whether the being now stands there. An entry that brings something to the being instead is left to verify-travel. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { unpackSurvey } from '../src/app/survey.ts';
import { buildPlanet, volunaAt, WORLD_SEED } from '../src/engine/world/index.ts';
import { isHappening, seenSigns, terraSigns, volunaSigns } from '../verify/place-signs.ts';
import { browserArgs, browserPath } from './browser-path.mjs';
import { surveyBytes } from './survey-bytes.mjs';

const VISITS = 2;
const SETTLES = 0.5;
const LOADING_MILLISECONDS = 1800000;

const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS });
const failures = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => failures.push(`page error: ${message}`));
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined, { timeout: LOADING_MILLISECONDS });
  await page.evaluate(() => window.ainaion.roots().open());
  await page.waitForFunction(() => window.ainaion.caves() && window.ainaion.roots().isOpen, { timeout: LOADING_MILLISECONDS });
  console.log(`open after ${process.uptime().toFixed(0)} s`);
  const { landings, caves, roots } = await page.evaluate((visits, settles) => {
    const places = [...new Set([...document.querySelectorAll('#menu [data-place]')].map(({ dataset }) => dataset.place))];
    const visit = (place) => {
      document.querySelector(`#menu [data-place="${place}"]`).click();
      window.ainaion.advance(settles);
      const { position, doors, monster, giants, nightwings } = window.ainaion.state();
      return { place, at: position, state: { doors, monster, giants, nightwings } };
    };
    const { up, across, inward, foot, radius } = window.ainaion.roots();
    const { foot: caveFoot, inward: caveInward, places: caverns, gallery } = window.ainaion.caves();
    return { landings: places.flatMap((place) => Array.from({ length: visits }, () => visit(place))), caves: { foot: caveFoot, inward: caveInward, places: caverns, gallery }, roots: { up, across, inward, foot, radius } };
  }, VISITS, SETTLES);
  const recipe = volunaAt(roots);
  const fixed = { ...terraSigns(buildPlanet(WORLD_SEED), unpackSurvey(surveyBytes())), ...volunaSigns({ recipe, seed: WORLD_SEED }, recipe.places(WORLD_SEED)) };
  const located = landings.filter(({ place }) => !isHappening(place));
  for (const { place, at, state } of located) {
    const isThere = { ...fixed, ...seenSigns({ state, caves, roots }) }[place];
    if (!isThere) failures.push(`${place} has no sign`);
    else if (!isThere(at)) failures.push(`${place} leads to ${at.map((each) => each.toFixed(0)).join(', ')}, which is no ${place}`);
  }
  if (!failures.length) console.log(`ok ${located.length} visits to ${located.length / VISITS} places of the menu all ended where the name says`);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
failures.forEach((failure) => console.log(`FAIL ${failure}`));
process.exitCode = failures.length ? 1 : 0;
