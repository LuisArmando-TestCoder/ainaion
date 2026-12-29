/** @central Times the loading of the page as a visitor meets it, with pictures drawn all along, until everything the world needs is ready: when each part was ready, how long the page itself worked on each, how long the graphics card took over every program it compiled, and every moment the page stood still. Freezes longer than `LOADING_LIMITS.freeze` are named with the part that was being made. On a Mac it measures the real graphics card, and a second run right after the first shows what the browser kept: node scripts/profile-loading.mjs [page] [query]. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { setTimeout as pause } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { hostFactor } from './host-speed.mjs';
import { freezesOver, hasEnded, LOADING_LIMITS, slowestPrograms, slowestSteps } from './loading-limits.mjs';

const [pagePath = 'dist/index.html', query = ''] = process.argv.slice(2);
const LOOKS_EVERY = 500;
const html = await readFile(pagePath);
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_LIMITS.givesUpMilliseconds });
const page = await browser.newPage();
await page.setViewport({ width: 640, height: 360 });
await page.evaluateOnNewDocument(() => {
  window.freezes = [];
  window.programs = [];
  window.shaderTexts = [];
  const { createShaderModule, createRenderPipelineAsync, createComputePipelineAsync } = GPUDevice.prototype;
  GPUDevice.prototype.createShaderModule = function (asked) {
    window.shaderTexts.push(asked.code);
    return createShaderModule.call(this, asked);
  };
  const timedProgram = (create) => function (asked) {
    const from = performance.mark('asked').startTime;
    return create.call(this, asked).finally(() => window.programs.push({ label: asked.label ?? 'unnamed', from: Math.round(from), milliseconds: Math.round(performance.mark('compiled').startTime - from) }));
  };
  GPUDevice.prototype.createRenderPipelineAsync = timedProgram(createRenderPipelineAsync);
  GPUDevice.prototype.createComputePipelineAsync = timedProgram(createComputePipelineAsync);
  new PerformanceObserver((list) => list.getEntries().forEach(({ startTime, duration }) => window.freezes.push({ at: Math.round(startTime), milliseconds: Math.round(duration) }))).observe({ entryTypes: ['longtask'] });
});
const host = hostFactor();
await page.goto(`http://127.0.0.1:${server.address().port}/?${query}`);
const seen = () => page.evaluate(() => ({ marks: performance.getEntriesByType('mark').map(({ name }) => name), state: document.body?.dataset.state }));
const isOpen = async () => hasEnded(await seen());
for (let waited = 0; !(await isOpen()); waited += LOOKS_EVERY) {
  if (waited > LOADING_LIMITS.givesUpMilliseconds) throw new Error('the world was never ready');
  await pause(LOOKS_EVERY);
}
const { reached, worked, freezes, programs, shaders, failure } = await page.evaluate((mark) => ({
  reached: performance.getEntriesByType('mark').filter(({ name }) => name.startsWith(`${mark} `)).map(({ name, startTime }) => ({ name: name.slice(mark.length + 1), at: Math.round(startTime) })),
  worked: window.ainaion?.state().buildMilliseconds ?? {},
  freezes: window.freezes,
  programs: window.programs,
  shaders: { count: window.shaderTexts.length, repeated: window.shaderTexts.length - new Set(window.shaderTexts).size, letters: window.shaderTexts.reduce((sum, text) => sum + text.length, 0) },
  failure: document.body.dataset.state === 'failed' && document.getElementById('notice').textContent,
}), LOADING_LIMITS.mark);
await browser.close();
server.closeAllConnections();
server.close();

const seconds = (milliseconds) => `${(milliseconds / 1000).toFixed(1)} s`;
console.log(`page of ${(html.length / 2 ** 20).toFixed(1)} MiB, host speed factor ${host.toFixed(2)}`);
console.log('reached');
reached.forEach(({ name, at }) => console.log(`  ${seconds(at).padStart(8)}  ${name}`));
console.log('the page itself worked longest on');
slowestSteps(worked).forEach(([name, milliseconds]) => console.log(`  ${seconds(milliseconds).padStart(8)}  ${name}`));
console.log(`the card compiled ${programs.length} programs from ${shaders.count} shaders of ${(shaders.letters / 2 ** 20).toFixed(1)} MiB, ${shaders.repeated} of them asked for again letter for letter; asked between ${seconds(Math.min(...programs.map(({ from }) => from)))} and ${seconds(Math.max(...programs.map(({ from }) => from)))}, the last ready at ${seconds(Math.max(...programs.map(({ from, milliseconds }) => from + milliseconds)))}`);
slowestPrograms(programs).forEach(({ label, from, milliseconds }) => console.log(`  ${seconds(milliseconds).padStart(8)}  ${label}, asked at ${seconds(from)}`));
const limit = LOADING_LIMITS.freeze * host;
const tooLong = freezesOver(freezes, limit, reached);
console.log(`${freezes.length} freezes, ${seconds(freezes.reduce((sum, { milliseconds }) => sum + milliseconds, 0))} together, the longest ${seconds(Math.max(0, ...freezes.map(({ milliseconds }) => milliseconds)))}`);
tooLong.forEach(({ at, milliseconds, during }) => console.log(`  stood still for ${seconds(milliseconds)} at ${seconds(at)}, while "${during}" was made; the limit is ${seconds(limit)}`));
if (failure) console.log(`FAIL: the page failed: ${failure}`);
process.exit(failure ? 1 : 0);
