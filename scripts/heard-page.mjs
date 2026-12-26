/** @central Opens the built page and hears it: `play` lets it run in real time and returns how loud each of its outputs is, first the world and then the music. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';

const LOADING_MILLISECONDS = 900000;

export async function listenToPage(failures) {
  const server = createServer(async (_, response) => response.setHeader('content-type', 'text/html').end(await readFile('dist/index.html')));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: [...browserArgs, '--autoplay-policy=no-user-gesture-required'], protocolTimeout: LOADING_MILLISECONDS });
  const page = await browser.newPage();
  page.on('pageerror', ({ message }) => failures.push(`page error: ${message}`));
  await page.setViewport({ width: 240, height: 135 });
  await page.evaluateOnNewDocument(() => {
    window.outputs = [];
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination && this.context instanceof AudioContext) {
        const meter = new AnalyserNode(this.context, { fftSize: 32768 });
        connect.call(this, meter);
        window.outputs.push(meter);
      }
      return connect.call(this, to, ...rest);
    };
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await page.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading' && window.ainaion.caves(), { timeout: LOADING_MILLISECONDS });
  await page.evaluate(() => {
    const DRAWS_EVERY = 0.12;
    const samples = new Float32Array(32768);
    const decibels = (meter) => {
      meter.getFloatTimeDomainData(samples);
      return 20 * Math.log10(Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length) + 1e-9);
    };
    window.play = async (seconds) => {
      const { context } = window.outputs[0];
      const ends = context.currentTime + seconds;
      for (let [last, drawn] = [context.currentTime, 0]; context.currentTime < ends; ) {
        const now = context.currentTime;
        window.ainaion.advance(Math.max(1 / 60, Math.min(0.25, now - last)));
        last = now;
        if (now - drawn > DRAWS_EVERY) {
          window.ainaion.showFrame(DRAWS_EVERY);
          drawn = now;
        }
        await new Promise(requestAnimationFrame);
      }
      return window.outputs.map(decibels);
    };
  });

  const play = (seconds) => page.evaluate((lasts) => window.play(lasts), seconds);
  const pick = (place) => page.evaluate((name) => document.querySelector(`#menu [data-place="${name}"]`).click(), place);
  const listenUntil = async (isSo, seconds) => {
    let levels = [];
    for (let second = 0; second < seconds; second++) {
      levels = await play(1);
      if (await isSo(levels)) return { levels, second };
    }
    return { levels, second: null };
  };
  const close = async () => {
    await browser.close();
    server.closeAllConnections();
    server.close();
  };
  return { browser, page, play, pick, listenUntil, close };
}
