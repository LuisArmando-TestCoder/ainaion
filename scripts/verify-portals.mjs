/** @central Opens and closes every kind of portal and fails when an outline is cut off by the box it is drawn in, when the box shrinks while the portal opens, when no outline is drawn, when ink stands still, or when the white room's paper shows inside the hole. */
import { createServer } from 'node:http';
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const bundle = await build({ entryPoints: ['verify/portal-outline.ts'], bundle: true, format: 'esm', write: false });
const server = createServer((_, response) => response.end(`<!doctype html><script type="module">${bundle.outputFiles[0].text}</script>`));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 600000 });
try {
  const tab = await browser.newPage();
  tab.on('console', (message) => console.log(`[console] ${message.text()}`));
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  await tab.waitForFunction(() => typeof window.measurePortalOutline === 'function');
  for (const { portal, moments, strongest, atTheEdge, edgeAt, mostLost, flowing, paperInside, isSound } of await tab.evaluate(() => window.measurePortalOutline())) {
    if (!isSound) process.exitCode = 1;
    console.log(`${isSound ? 'ok  ' : 'FAIL'} a portal ${portal}, ${moments} moments of opening: its outline is up to ${strongest.toFixed(2)} strong, ${atTheEdge.toFixed(3)} of it reaches the edge of its box (when ${(100 * edgeAt).toFixed(0)}% open), and the box shrinks by ${mostLost} pixels at most; ${(100 * flowing).toFixed(0)}% of it has flowed; ${paperInside.toFixed(3)} of the white room's paper shows inside it`);
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
