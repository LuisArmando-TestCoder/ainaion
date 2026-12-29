/** @central Counts what each place asks of the graphics card: the points and the passes of one picture, and the groups its reckoning runs in. Nothing is painted and no program for painting is built, so it also works where no real card is, and in the temple. Every place is counted at its own moment of the world's life, so the count is the same whichever places are counted with it, and the calmest of a few pictures counts, since some work is done once and not again. The groups are those of the busiest picture, so work that is dealt out over many pictures must stay dealt out. */
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { markOf, noteCount } from './drawing-counted.mjs';
import { DRAWING_LIMITS as BUDGET, WIDEST_BOUNDS } from './drawing-limits.mjs';
import { firstCaster, widestCaster } from '../src/engine/gpu/casters.ts';
import { widestPrints } from '../src/engine/world/giant-print.ts';
import { normalize, sub } from '../src/engine/math/vec3.ts';
import { chordIn } from '../src/engine/world/roots/chord.ts';
import { farFloor } from '../src/engine/world/roots/far-cave.ts';
import { PLATEAU_BALL, RIFT_FRAME } from '../src/engine/world/roots/salar.ts';
import { buildPlanet, DAY_SECONDS, fromShrine, localClock, planRoots, templeOn } from '../src/engine/world/index.ts';

const { shrine } = templeOn(buildPlanet(7));
function inHall({ hour, being, eye, target }, now) {
  const [at, from, toward] = [being, eye, target].map((spot) => fromShrine(shrine, spot));
  return { at, from, toward, facing: normalize(sub(toward, at)), wait: ((hour - localClock(shrine.up, now).hour + 24) % 24) * (DAY_SECONDS / 24) };
}
const { points: rootPoints } = planRoots().way;
const alongRoots = (share) => [0, 1].map((ahead) => { const [x, y, z] = rootPoints[Math.floor(share * (rootPoints.length - 2)) + ahead].at; return [x, y + 4, z]; });
const alongFarCaves = (spots) => spots.map(([x, z]) => [x, farFloor(x, z) + 1, z]);
const alongChord = (metres) => {
  const chord = chordIn(RIFT_FRAME);
  return [0, 20].map((ahead) => {
    const [x, y, z] = chord.worldOf({ aside: 0, over: -5, along: metres + ahead });
    return [(x / y) * PLATEAU_BALL, Math.hypot(x, y, z) - PLATEAU_BALL + 1, (z / y) * PLATEAU_BALL];
  });
};
const spotsAt = ({ along, farCaves, chord }) => (along !== undefined ? alongRoots(along) : farCaves ? alongFarCaves(farCaves) : chord !== undefined ? alongChord(chord) : undefined);
const START = { at: [0.2346916, 0.9538933, -0.1870892], facing: [0.1435082, -0.0786404, -0.1144027] };
const startOf = (place) => 5 + Object.keys(BUDGET).indexOf(place) * 2 * DAY_SECONDS;
const PICTURE = { width: 356, height: 298, pictures: 3 };
const HEAVIEST_SHOWN = 6;
const WIDEST_OF = { 'the being\'s own shadow': firstCaster, 'any shadow body': widestCaster, 'giant prints': widestPrints };
const asked = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(BUDGET);
const unknown = asked.filter((place) => !BUDGET[place]);
if (unknown.length > 0) throw new Error(`No budget for ${unknown.join(', ')}`);
const places = Object.keys(BUDGET).filter((place) => asked.includes(place));

function countWork(bounded) {
  const work = { isCounting: false, passes: 0, groups: 0, draws: [], written: {} };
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
    const pipeline = descriptor.layout === 'auto' ? await create(descriptor) : {};
    names.set(pipeline, descriptor.label ?? descriptor.vertex.entryPoint);
    return pipeline;
  });
  wrap(GPURenderPassEncoder, 'setPipeline', function (_, pipeline) {
    bound.set(this, names.get(pipeline));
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
  wrap(GPUQueue, 'writeBuffer', (write, buffer, offset, data, ...rest) => {
    if (work.isCounting && bounded.includes(buffer.label)) work.written[buffer.label] = Array.from(data);
    return write(buffer, offset, data, ...rest);
  });
  for (const method of ['beginRenderPass', 'beginComputePass']) {
    wrap(GPUCommandEncoder, method, (begin, ...args) => {
      if (work.isCounting) work.passes += 1;
      return begin(...args);
    });
  }
  wrap(GPUComputePassEncoder, 'dispatchWorkgroups', (dispatch, wide, tall = 1, deep = 1) => {
    if (work.isCounting) work.groups += wide * tall * deep;
    return dispatch(wide, tall, deep);
  });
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
  window.workOf = async (place, { width, height, pictures }, { hour, zoom, hall, from, startsAt, opens, amongRoots, stands }) => {
    if (opens) await window.ainaion[opens]().open();
    window.ainaion.skip(startsAt - window.ainaion.state().seconds);
    window.ainaion.watchFrom(null);
    window.ainaion.standAt(from.at, from.facing);
    window.ainaion.lookTo(0, 0);
    window.ainaion.advance(1);
    document.querySelector(`[data-place="${place}"]`)?.click();
    window.ainaion.advance(1);
    if (hour) document.querySelector(`[data-hour="${hour}"]:not([data-place])`).click();
    if (hall) {
      window.ainaion.skip(hall.wait);
      window.ainaion.perchAt(hall.at, hall.facing);
      window.ainaion.watchFrom(hall.from, hall.toward);
    }
    if (stands) window.ainaion.perchAt(stands.at, stands.facing);
    if (amongRoots) {
      const { up, across, inward, radius } = window.ainaion.roots();
      const [[x, y, z], [toX, , toZ]] = amongRoots;
      const [stand, ahead] = [[x, radius, z], [toX - x, 0, toZ - z]].map(([a, b, c]) => up.map((value, axis) => value * b + across[axis] * a + inward[axis] * c));
      const size = (radius + y) / Math.hypot(...stand);
      window.ainaion.perchAt(stand.map((value) => value * size), ahead);
    }
    window.ainaion.advance(1.3);
    if (zoom) window.ainaion.setView(zoom, 0);
    await window.ainaion.capture(width, height);
    work.written = {};
    let calmest = { passes: Infinity, draws: [] };
    let groups = 0;
    for (let picture = 0; picture < pictures; picture++) {
      Object.assign(work, { isCounting: true, passes: 0, groups: 0, draws: [] });
      await window.ainaion.capture(width, height);
      work.isCounting = false;
      groups = Math.max(groups, work.groups);
      if (work.passes < calmest.passes) calmest = { passes: work.passes, draws: work.draws };
    }
    const parts = {};
    for (const entry of calmest.draws) parts[entry.name] = (parts[entry.name] ?? 0) + (await pointsOf(entry));
    return { passes: calmest.passes, groups, parts, written: work.written };
  };
}

const html = await readFile('dist/index.html');
const mark = markOf(html);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({
  executablePath: browserPath(),
  headless: 'new',
  args: browserArgs,
  protocolTimeout: 900000,
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', ({ message }) => errors.push(message));
await page.evaluateOnNewDocument(countWork, Object.values(WIDEST_BOUNDS).map(({ buffer }) => buffer));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 900000 });
const thousands = (groups) => `${Math.ceil(groups / 1e3)}k`;
const millions = (points) => `${(points / 1e6).toFixed(2)}M`;
for (const place of places) {
  const budget = BUDGET[place];
  const startsAt = startOf(place);
  const hall = budget.hall && inHall(budget.hall, startsAt);
  const amongRoots = spotsAt(budget);
  const { passes, groups, parts, written } = await page.evaluate((at, picture, how) => window.workOf(at, picture, how), place, PICTURE, { hour: budget.hour, zoom: budget.zoom, hall, from: START, startsAt, opens: budget.opens, amongRoots, stands: budget.stands });
  const points = Object.values(parts).reduce((sum, part) => sum + part, 0);
  const widest = Object.entries(WIDEST_OF).map(([name, widestOf]) => ({ name, metres: written[WIDEST_BOUNDS[name].buffer] ? widestOf(written[WIDEST_BOUNDS[name].buffer]) : 0, most: budget.widest?.[name] ?? WIDEST_BOUNDS[name].metres }));
  const { groups: mostGroups = Infinity } = budget;
  const tooWide = widest.filter(({ metres, most }) => metres > most);
  const isInside = points > 0 && points <= budget.points && passes <= budget.passes && groups <= mostGroups && tooWide.length === 0;
  if (!isInside) process.exitCode = 1;
  noteCount(place, mark, isInside);
  const heaviest = Object.entries(parts).sort((a, b) => b[1] - a[1]).slice(0, HEAVIEST_SHOWN).map(([name, part]) => `${name} ${millions(part)}`);
  console.log(`${isInside ? 'ok' : 'FAIL'} ${place}: ${millions(points)} points of ${millions(budget.points)}, ${passes} passes of ${budget.passes}, ${thousands(groups)} groups${mostGroups < Infinity ? ` of ${thousands(mostGroups)}` : ''} (${heaviest.join(', ')}); widest ${widest.map(({ name, metres, most }) => `${name} ${metres.toFixed(0)} m of ${most}`).join(', ')}`);
}
const failure = await page.evaluate(() => document.body.dataset.state === 'failed' && document.getElementById('notice').textContent);
if (failure) errors.push(failure);
errors.forEach((error) => console.log(`FAIL: ${error}`));
if (errors.length > 0) process.exitCode = 1;
await browser.close();
server.closeAllConnections();
server.close();
