import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browserArgs, browserPath } from './browser-path.mjs';
import { hostFactor } from './host-speed.mjs';

const LIMITS = { longestTaskMilliseconds: 16, grownKilobytesPerMix: 12, grownKilobytesPerOpening: 60, nodesPerOpening: 2 };

const LARGE_JARS = [{ C: 40, H: 56 }, { C: 12, H: 22, O: 11 }, { C: 6, H: 6 }, { C: 10, H: 14, N: 2 }, { C: 12, H: 20, O: 4 }, { C: 9, H: 16, O: 5, N: 3, S: 3 }];
const TRIES = 3;
const MIXES = 24;
const OPENINGS = 12;
const FILLING_FRAMES = 40;

const html = await readFile('dist/laboratory.html');
const server = createServer((_, response) => response.setHeader('content-type', 'text/html').end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: 180000 });
const page = await browser.newPage();
const failures = [];
page.on('pageerror', (error) => failures.push(`page error: ${error.message}`));
await page.evaluateOnNewDocument(() => {
  GPUCanvasContext.prototype.configure = function ({ device, format }) {
    Object.assign(this.canvas, { device, format });
  };
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    const { canvas } = this;
    canvas.drawn ??= canvas.device.createTexture({ size: [canvas.width, canvas.height], format: canvas.format, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    return canvas.drawn;
  };
  let isDrawn = Promise.resolve();
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (commands) {
    submit.call(this, commands);
    isDrawn = this.onSubmittedWorkDone();
  };
  const ask = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (call) => void isDrawn.then(() => ask(call));
});
await page.setViewport({ width: 360, height: 300 });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.laboratory, { timeout: 20000 });
const session = await page.createCDPSession();

const mix = async (recipe) => {
  await page.evaluate((next) => window.laboratory.bench.fill(next), recipe);
  await page.waitForFunction(() => window.laboratory.bench.picture().reading?.isComplete, { timeout: 150000, polling: 100 });
};
const READINGS = 3;
const heldNow = async () => {
  await page.evaluate(async (frames) => {
    for (let frame = 0; frame < frames; frame++) await new Promise(requestAnimationFrame);
  }, FILLING_FRAMES);
  await session.send('HeapProfiler.collectGarbage');
  await session.send('HeapProfiler.collectGarbage');
  const { JSHeapUsedSize, Nodes } = await page.metrics();
  return { kilobytes: JSHeapUsedSize / 1024, nodes: Nodes };
};
const held = async () => {
  const readings = [];
  while (readings.length < READINGS) readings.push(await heldNow());
  return { kilobytes: Math.min(...readings.map(({ kilobytes }) => kilobytes)), nodes: Math.min(...readings.map(({ nodes }) => nodes)) };
};
const folder = await mkdtemp(join(tmpdir(), 'laboratory-'));
const longestTaskWhile = async (work) => {
  const path = join(folder, 'trace.json');
  await page.tracing.start({ path, categories: ['toplevel', 'devtools.timeline', 'disabled-by-default-devtools.timeline', '__metadata'] });
  await work();
  await page.tracing.stop();
  const { traceEvents } = JSON.parse(await readFile(path, 'utf8'));
  const threads = new Set(traceEvents.filter(({ name, args }) => name === 'thread_name' && args.name === 'CrRendererMain').map(({ pid, tid }) => `${pid}:${tid}`));
  const tasks = traceEvents.filter(({ name, dur, pid, tid }) => name.endsWith('RunTask') && dur && threads.has(`${pid}:${tid}`)).map(({ dur }) => dur / 1000);
  return Math.max(...tasks);
};
const report = (what, found, limit, unit) => {
  const isKept = found <= limit;
  console.log(`${isKept ? 'ok' : 'not ok'} ${what}: ${found.toFixed(1)} ${unit}, limit ${limit.toFixed(1)}`);
  if (!isKept) failures.push(what);
};

const reopen = () => page.evaluate(async () => {
  window.reopenLaboratory();
  await window.laboratory.isReady;
});
const slack = hostFactor();
const longestAllowed = LIMITS.longestTaskMilliseconds * slack;
const repeatedLongest = async (work) => {
  let least = Infinity;
  for (let attempt = 0; attempt < TRIES && least > longestAllowed; attempt++) {
    if (attempt > 0) await reopen();
    least = Math.min(least, await longestTaskWhile(work));
  }
  return least;
};
for (const recipe of LARGE_JARS) {
  const longest = await repeatedLongest(async () => {
    await mix(recipe);
    await page.evaluate(() => window.laboratory.bench.make());
  });
  report(`longest block of the page while ${Object.entries(recipe).flat().join('')} joins and is made`, longest, longestAllowed, 'ms');
}
for (const name of ['atoms', 'pairs', 'shelf', 'method', 'molecule']) {
  const longest = await repeatedLongest(async () => {
    await page.evaluate((next) => window.laboratory.goTo(next), name);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  });
  report(`longest block while turning to ${name}`, longest, longestAllowed, 'ms');
}

await page.setViewport({ width: 240, height: 200 });
const mixMany = async (count) => {
  for (let index = 0; index < count; index++) await mix({ C: 1, H: 2 + (index % 3), O: 1 + (index % 2) });
};
await mixMany(MIXES / 4);
const beforeMixes = await held();
await mixMany(MIXES);
const afterMixes = await held();
report('memory kept by each mix', (afterMixes.kilobytes - beforeMixes.kilobytes) / MIXES, LIMITS.grownKilobytesPerMix, 'KB');
for (let index = 0; index < 3; index++) await reopen();
const beforeOpenings = await held();
for (let index = 0; index < OPENINGS; index++) await reopen();
const afterOpenings = await held();
report('memory kept by each opening', (afterOpenings.kilobytes - beforeOpenings.kilobytes) / OPENINGS, LIMITS.grownKilobytesPerOpening, 'KB');
report('page parts kept by each opening', (afterOpenings.nodes - beforeOpenings.nodes) / OPENINGS, LIMITS.nodesPerOpening, 'nodes');

await rm(folder, { recursive: true });
await browser.close();
server.closeAllConnections();
server.close();
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
