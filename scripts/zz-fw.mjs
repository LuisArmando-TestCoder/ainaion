import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { FARTHEST_ZOOM } from '../src/app/follow-camera.ts';

const BUDGET = {
  opening: { points: 4.7e6, passes: 42 },
  grass: { points: 4.7e6, passes: 42 },
  wood: { points: 5.2e6, passes: 42 },
  boat: { points: 3.6e6, passes: 42 },
  garden: { points: 7.1e6, passes: 42 },
  'far-portal': { points: 6.9e6, passes: 52 },
  'sand-grass': { points: 2.9e6, passes: 42, hour: 'noon' },
  medusas: { points: 2.6e6, passes: 42 },
  evening: { points: 5.2e6, passes: 42 },
  stairs: { points: 2.8e6, passes: 42, hour: 'noon' },
  mountain: { points: 7.1e6, passes: 42 },
  temple: { points: 7.1e6, passes: 42 },
  sierra: { points: 7.1e6, passes: 42 },
  cave: { points: 7.1e6, passes: 44 },
  gallery: { points: 1.5e6, passes: 36 },
  space: { points: 2.6e6, passes: 42, zoom: FARTHEST_ZOOM },
};
const PICTURE = { width: 356, height: 298 };
const HEAVIEST_SHOWN = 6;
const places = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(BUDGET);
const unknown = places.filter((place) => !BUDGET[place]);
if (unknown.length > 0) throw new Error(`No budget for ${unknown.join(', ')}`);

function countWork() {
  const work = { isCounting: false, passes: 0, draws: [] };
  const names = new WeakMap();
  const bound = new WeakMap();
  const wrap = (owner, method, around) => {
    const original = owner.prototype[method];
    owner.prototype[method] = function (...args) {
      return around.call(this, (...changed) => original.apply(this, changed), ...args);
    };
  };
  const draw = (entry) => work.isCounting && work.draws.push(entry);
  wrap(GPUAdapter, 'requestDevice', async (request, ...args) => (work.device = await request(...args)));
  wrap(GPUDevice, 'createBuffer', (create, descriptor) => create({ ...descriptor, usage: descriptor.usage & GPUBufferUsage.INDIRECT ? descriptor.usage | GPUBufferUsage.COPY_SRC : descriptor.usage }));
  wrap(GPUDevice, 'createRenderPipelineAsync', async (create, descriptor) => {
    const pipeline = await create(descriptor);
    names.set(pipeline, descriptor.label ?? descriptor.vertex.entryPoint);
    return pipeline;
  });
  wrap(GPURenderPassEncoder, 'setPipeline', function (set, pipeline) {
    bound.set(this, names.get(pipeline));
    set(pipeline);
  });
  for (const method of ['draw', 'drawIndexed']) {
    wrap(GPURenderPassEncoder, method, function (_, points, instances = 1) {
      draw({ name: bound.get(this), points: points * instances });
    });
  }
  for (const method of ['drawIndirect', 'drawIndexedIndirect']) {
    wrap(GPURenderPassEncoder, method, function (_, args, offset) {
      draw({ name: bound.get(this), args, offset });
    });
  }
  for (const method of ['beginRenderPass', 'beginComputePass']) {
    wrap(GPUCommandEncoder, method, (begin, ...args) => {
      if (work.isCounting) work.passes += 1;
      return begin(...args);
    });
  }
  const pointsOf = async ({ points, args, offset }) => {
    if (!args) return points;
    const reader = work.device.createBuffer({ size: 8, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = work.device.createCommandEncoder();
    encoder.copyBufferToBuffer(args, offset, reader, 0, 8);
    work.device.queue.submit([encoder.finish()]);
    await reader.mapAsync(GPUMapMode.READ);
    const [each, instances] = new Uint32Array(reader.getMappedRange());
    reader.destroy();
    return each * instances;
  };
  window.workOf = async (place, { width, height }, { hour, zoom }) => {
    window.ainaion.advance(1); console.log('LAP advanced', place);
    document.querySelector(`[data-place="${place}"]`)?.click();
    if (hour) document.querySelector(`[data-hour="${hour}"]:not([data-place])`).click();
    console.log('LAP clicked'); window.ainaion.advance(1.3); console.log('LAP arrived');
    if (zoom) window.ainaion.setView(zoom, 0);
    await window.ainaion.capture(width, height);
    console.log('LAP first capture'); Object.assign(work, { isCounting: true, passes: 0, draws: [] });
    await window.ainaion.capture(width, height);
    work.isCounting = false;
    const parts = {};
    for (const entry of work.draws) parts[entry.name] = (parts[entry.name] ?? 0) + (await pointsOf(entry));
    return { passes: work.passes, parts };
  };
}

const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({
  executablePath: browserPath(),
  headless: 'new',
  args: browserArgs,
  protocolTimeout: 900000,
});
const t0=process.hrtime.bigint(); const lap=(n)=>console.log(n, Number((process.hrtime.bigint()-t0)/1000000n)/1000);
const page = await browser.newPage();
page.on('console', (m) => m.text().startsWith('LAP') && lap(m.text()));
const errors = [];
page.on('pageerror', ({ message }) => errors.push(message));
await page.evaluateOnNewDocument(countWork);
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 900000 });
lap('loaded');
const millions = (points) => `${(points / 1e6).toFixed(2)}M`;
for (const place of places) {
  const budget = BUDGET[place];
  const { passes, parts } = await page.evaluate((at, picture, asked) => window.workOf(at, picture, asked), place, PICTURE, { hour: budget.hour, zoom: budget.zoom });
  const points = Object.values(parts).reduce((sum, part) => sum + part, 0);
  const isInside = points > 0 && points <= budget.points && passes <= budget.passes;
  if (!isInside) process.exitCode = 1;
  const heaviest = Object.entries(parts).sort((a, b) => b[1] - a[1]).slice(0, HEAVIEST_SHOWN).map(([name, part]) => `${name} ${millions(part)}`);
  console.log(`${isInside ? 'ok' : 'FAIL'} ${place}: ${millions(points)} points of ${millions(budget.points)}, ${passes} passes of ${budget.passes} (${heaviest.join(', ')})`);
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) errors.push(failure);
errors.forEach((error) => console.log(`FAIL: ${error}`));
if (errors.length > 0) process.exitCode = 1;
await browser.close();
server.closeAllConnections();
server.close();
