/** @central Flies the staff glider over Voluna and photographs it on the way, for the streaks of speed, the vapour over the wing and the inside of the clouds: node scripts/shoot-flight.mjs [folder] [flights] [hour] [page]. Each flight sets out at its own height, and may bank hard or dive before the picture is taken. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { paintTemplePlainly } from './plain-temple.mjs';
import { browserArgs, browserPath } from './browser-path.mjs';
import { add, length, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { buildPlanet, heapsOf, surfaceRadius, volunaAt, WORLD_SEED } from '../src/engine/world/index.ts';

const FLIGHTS = {
  low: { metresUp: 70, holds: ['KeyW'], seconds: 3.5 },
  turn: { metresUp: 120, holds: ['KeyW'], seconds: 3, thenHolds: ['KeyA', 'KeyS'], thenSeconds: 0.6 },
  enter: { cloudAhead: 60, holds: [], seconds: 2 },
  inside: { cloudAhead: 0, holds: [], seconds: 2 },
};
const FROM_RIFT = 700;
const CLOUD = { fromRift: 1600, stoutest: 70, up: [340, 480] };
const LOADING_MILLISECONDS = 600000;
const SIZE = { width: 800, height: 450 };
const [folder = 'flight', flights = Object.keys(FLIGHTS).join(','), hour = 'dusk', page = 'dist/index.html'] = process.argv.slice(2);

const flyAndLook = async ({ at, facing, metresUp, holds, seconds, thenHolds = [], thenSeconds = 0, hour, size }) => {
  const { advance, state, perchAt, liftBy, capture } = window.ainaion;
  const press = (codes, isDown) => codes.forEach((code) => window.dispatchEvent(new KeyboardEvent(isDown ? 'keydown' : 'keyup', { code })));
  const hold = (codes, held) => {
    press(codes, true);
    advance(held);
    press(codes, false);
  };
  const waitFor = (stages, most) => {
    for (let waited = 0; waited < most && !stages.includes(state().glider.stage); waited += 0.2) advance(0.2);
    return state().glider.stage;
  };
  if (state().glider.stage === 'waiting') {
    document.querySelector('#menu [data-place="glider"]').click();
    advance(1);
    hold(['KeyG'], 0.1);
    waitFor(['open'], 10);
  }
  document.querySelector(`[data-hour="${hour}"]:not([data-place])`).click();
  perchAt(at, facing);
  advance(0.2);
  hold(['KeyG'], 0.1);
  const opened = waitFor(['open'], 8);
  liftBy(metresUp);
  const stage = `${opened}, ${waitFor(['flying'], 3)}`;
  hold(holds, seconds);
  press(thenHolds, true);
  advance(thenSeconds);
  let picture = '';
  for (let frame = 0; frame < 3; frame++) {
    advance(1 / 60);
    picture = await capture(size.width, size.height, 1);
  }
  press(thenHolds, false);
  return { picture, stage, glider: state().glider };
};

await mkdir(folder, { recursive: true });
const html = await readFile(page);
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ executablePath: browserPath(), headless: 'new', args: browserArgs, protocolTimeout: LOADING_MILLISECONDS * 2 });
try {
  const world = await browser.newPage();
  world.on('pageerror', ({ message }) => console.log(`[pageerror] ${message}`));
  world.on('console', (message) => message.type() === 'error' && console.log(`[console] ${message.text().slice(0, 600)}`));
  await world.evaluateOnNewDocument(paintTemplePlainly);
  await world.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
  await world.waitForFunction(() => window.ainaion !== undefined && document.body.dataset.state !== 'loading', { timeout: LOADING_MILLISECONDS });
  const rift = await world.evaluate(async () => {
    const { up, across, inward, open } = window.ainaion.roots();
    await open();
    return { up, across, inward };
  });
  const planet = buildPlanet(WORLD_SEED, volunaAt(rift));
  const over = normalize(add(scale(rift.up, planet.recipe.shape.radius), scale(rift.across, FROM_RIFT)));
  const besideRift = scale(normalize(add(scale(rift.up, planet.recipe.shape.radius), scale(rift.across, CLOUD.fromRift))), length(rift.up) * planet.recipe.shape.radius);
  const upOf = (at) => length(at) - planet.recipe.shape.radius;
  const cloud = heapsOf(planet.recipe.clouds, planet.recipe.shape.radius, planet.seed)
    .filter(({ at, isHeap, radius }) => isHeap && radius > CLOUD.stoutest && upOf(at) > CLOUD.up[0] && upOf(at) < CLOUD.up[1])
    .reduce((nearest, heap) => (length(sub(heap.at, besideRift)) < length(sub(nearest.at, besideRift)) ? heap : nearest));
  console.log(`the cloud is ${cloud.radius.toFixed(0)} m stout and ${upOf(cloud.at).toFixed(0)} m up`);
  console.log(`ready, ${process.uptime().toFixed(0)} s in`);
  for (const name of flights.split(',')) {
    const { cloudAhead, ...flight } = FLIGHTS[name];
    const setsOut = cloudAhead === undefined ? over : normalize(sub(cloud.at, scale(rift.across, cloud.radius + cloudAhead)));
    const begins = cloudAhead === 0 ? normalize(cloud.at) : setsOut;
    const at = scale(begins, surfaceRadius(planet, begins));
    const metresUp = flight.metresUp ?? length(cloud.at) - length(at);
    const facing = cloudAhead === undefined ? scale(rift.inward, -1) : rift.across;
    const { picture, ...told } = await world.evaluate(flyAndLook, { at, facing, hour, size: SIZE, ...flight, metresUp });
    await writeFile(`${folder}/${name}-${hour}.png`, Buffer.from(picture.split(',')[1], 'base64'));
    console.log(`${name}: ${JSON.stringify(told)}, ${process.uptime().toFixed(0)} s in`);
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
