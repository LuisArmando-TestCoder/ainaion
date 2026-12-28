/** @central Stands in the prairie of Voluna, and in the meadow and the dunes of the first planet, and looks at its grass and little flowers from ever farther away. Fails when a shader or a draw is refused, or when a stage of the flowers or the strands of the grass cost more corners than they may, or when bare ground shows through the grass from any side: along the comb, across it, against it, from above and by night, near by and as far as the clumps reach, or when the ground between far clumps is of another colour than they are, or when grass is lost from the air as the lens rises, or when the painted grass of the far ground is of another colour or grain than the grown grass it takes over from, or when the lowest detail costs nearly as much as the full one. `node scripts/verify-meadow.mjs [folder] [views] [width] [height]` keeps the pictures. */
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { STRANDS_MOST_CORNERS } from '../src/engine/world/grass-field.ts';
import { FLOWER_DOTS, FLOWERS_NEAR, WILDFLOWER_STAGES } from '../src/engine/world/wildflowers.ts';

const { bloom, simple, blot, dot } = WILDFLOWER_STAGES;
const MOST_CORNERS = {
  strands: [STRANDS_MOST_CORNERS],
  [FLOWERS_NEAR.name]: [bloom.mostCorners, simple.mostCorners, simple.mostCorners, blot.mostCorners],
  [FLOWER_DOTS.name]: [dot.mostCorners],
};
const MOST_BALD = { whole: 0.12, patch: 0.35, far: 0.07, farStain: 0.18, hole: 0.9 };
const LOOKING_DOWN = { metresUp: 2.6, pitch: -0.6, walkerAhead: 3, wind: 4, detail: 0 };
const ON_HILLSIDES = { land: 'first meadow', most: { whole: 0.21, patch: 0.5, far: 0.22, farStain: 0.27 } };
const FAR_BANDS = { metresUp: 4.5, pitch: -0.2, walkerAhead: 7, wind: 4, fromComb: 2.4, detail: 0, isFarJudged: true };
const FROM_THE_AIR = { pitch: -1.45, wind: 6, fromComb: 0.6, isFromAir: true };
const fromTheAir = (metresUp, more = {}) => ({ ...FROM_THE_AIR, metresUp, walkerAhead: metresUp / Math.tan(-FROM_THE_AIR.pitch), ...more });
const SIGHTS = {
  'zoom-20': fromTheAir(20),
  'zoom-35': fromTheAir(35),
  'zoom-70': fromTheAir(70),
  'zoom-150': fromTheAir(150),
  'zoom-400': fromTheAir(400),
  'zoom-slant': { metresUp: 28, pitch: -0.5, walkerAhead: 45, wind: 6, fromComb: 0.6, isFromAir: true },
  close: { metresUp: 0.75, turn: 0, pitch: -0.24, walkerAhead: 2, wind: 3 },
  near: { metresUp: 1.5, turn: 0, pitch: -0.28, walkerAhead: 3, wind: 4 },
  middle: { metresUp: 2.4, turn: 0.5, pitch: -0.16, walkerAhead: 6, wind: 5 },
  far: { metresUp: 9, turn: 0.2, pitch: -0.2, walkerAhead: 12, wind: 5 },
  blooms: { metresUp: 1.5, turn: -0.567, pitch: -0.288, walkerAhead: 3, wind: 4, fovY: 0.16 },
  heads: { metresUp: 1.5, turn: -0.25, pitch: -0.2, walkerAhead: 3, wind: 4, fovY: 0.45 },
  along: { ...LOOKING_DOWN, fromComb: 0 },
  aside: { ...LOOKING_DOWN, fromComb: Math.PI / 2 },
  across: { ...LOOKING_DOWN, fromComb: -Math.PI / 2 },
  against: { ...LOOKING_DOWN, fromComb: Math.PI },
  aerial: { metresUp: 7, pitch: -1.45, walkerAhead: 0, wind: 4, fromComb: 0 },
  night: { ...LOOKING_DOWN, pitch: -0.3, fromComb: 2, isNight: true },
  'night-aerial': { metresUp: 7, pitch: -1.1, walkerAhead: 2, wind: 4, fromComb: 1, isNight: true },
  'far-day': { ...FAR_BANDS },
  'far-night': { ...FAR_BANDS, isNight: true },
  'far-along': { ...FAR_BANDS, metresUp: 7, pitch: -0.3, fromComb: 0.3, isNight: true, detail: 1 },
  'first-against': { ...LOOKING_DOWN, fromComb: Math.PI, ...ON_HILLSIDES },
  'first-aside': { ...LOOKING_DOWN, fromComb: Math.PI / 2, ...ON_HILLSIDES },
  'first-far': { ...FAR_BANDS, ...ON_HILLSIDES },
  'first-night': { ...FAR_BANDS, isNight: true, ...ON_HILLSIDES },
  'dune-aside': { ...LOOKING_DOWN, fromComb: Math.PI / 2, land: 'first dunes', isOpenGround: true },
  'dune-far': { ...FAR_BANDS, land: 'first dunes', isFarJudged: false, isOpenGround: true },
  'snow-aside': { ...LOOKING_DOWN, fromComb: Math.PI / 2, land: 'first snow', isOpenGround: true },
  'snow-far': { ...FAR_BANDS, land: 'first snow', isFarJudged: false, isOpenGround: true },
  'tundra-aside': { ...LOOKING_DOWN, fromComb: Math.PI / 2, land: 'first tundra', isOpenGround: true },
  'tundra-far': { ...FAR_BANDS, land: 'first tundra', isFarJudged: false, isOpenGround: true },
  ray: { metresUp: 1.6, turn: 0, pitch: -0.22, walkerAhead: 5.5, wind: 3, isUnderCanopy: true },
};
const HANDED_OVER = {
  'handover-day': fromTheAir(45),
  'handover-slant': { metresUp: 22, pitch: -0.9, walkerAhead: 20, wind: 6, fromComb: 2 },
  'handover-night': fromTheAir(45, { isNight: true }),
  'handover-first': fromTheAir(45, { land: 'first meadow' }),
};
const HANDOVER = { offColour: 0.12, grain: [0.55, 1.5] };
const SPARED = { metresUp: 2.4, pitch: -0.25, walkerAhead: 4.5, wind: 4, fromComb: 2, land: 'first meadow', countsPixels: true };
const MOST_AT_LOWEST = { corners: 0.48, pixels: 0.95 };
const sumOf = (numbers) => numbers.reduce((sum, each) => sum + each, 0);
const [folder, asked, width = '800', height = '450'] = process.argv.slice(2);

const bundle = await build({ entryPoints: ['verify/meadow-stage.ts'], bundle: true, format: 'esm', write: false, outdir: 'verify-out', loader: { '.bin': 'binary' } });
const server = createServer((_, response) => response.end(`<!doctype html><script type="module">${bundle.outputFiles[0].text}</script>`));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({ protocolTimeout: 600000, executablePath: browserPath(), headless: 'new', args: browserArgs });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(`page: ${error.message}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.meadowStage !== undefined, { timeout: 240000 });
for (const [name, sight] of Object.entries(SIGHTS).filter(([name]) => !asked || asked.split(',').includes(name))) {
  const most = sight.most ?? MOST_BALD;
  const { png, corners, errors, bald, baldest, farBald, farBaldest, farStain } = await page.evaluate((from, size) => window.meadowStage.photograph(from, ...size), sight, [Number(width), Number(height)]);
  const overruns = sight.isFromAir ? [] : Object.entries(MOST_CORNERS).flatMap(([layer, limits]) => limits.flatMap((limit, index) => (corners[layer][index] > limit ? [`${layer} ${index} draws ${corners[layer][index]} corners, ${limit} at most`] : [])));
  const balding = sight.isFromAir || sight.fromComb === undefined || sight.isOpenGround ? [] : [[bald, most.whole, 'of the grass near by'], [baldest, most.patch, 'of its worst patch'], ...(sight.isFarJudged ? [[farBald, most.far, 'of the grass far off']] : [])].filter(([share, limit]) => share > limit).map(([share, limit, of]) => `${(share * 100).toFixed(1)}% ${of} is bald, ${(limit * 100).toFixed(0)}% at most`);
  const stained = sight.isFarJudged && farStain > most.farStain ? [`the ground between far grass is ${(farStain * 100).toFixed(0)}% off its colour, ${(most.farStain * 100).toFixed(0)}% at most`] : [];
  const holes = sight.isFromAir && farBaldest > MOST_BALD.hole ? [`${(farBaldest * 100).toFixed(0)}% of one patch has lost its grass from the air, ${(MOST_BALD.hole * 100).toFixed(0)}% at most`] : [];
  const complaints = [...balding, ...holes, ...stained, ...errors.slice(0, 3).map((error) => error.slice(0, 1500)), ...overruns];
  if (complaints.length > 0) process.exitCode = 1;
  console.log([`${complaints.length > 0 ? 'FAIL' : 'ok'} ${name}, bald ${(bald * 100).toFixed(1)}%, worst patch ${(baldest * 100).toFixed(1)}%, far bald ${(farBald * 100).toFixed(1)}%, at worst ${(farBaldest * 100).toFixed(0)}%, stained ${(farStain * 100).toFixed(0)}%, after ${process.uptime().toFixed(0)} s: ${JSON.stringify(corners)}`, ...complaints].join('\n  '));
  if (!folder) continue;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, `${name}.png`), Buffer.from(png.split(',')[1], 'base64'));
}
for (const [name, sight] of Object.entries(HANDED_OVER).filter(([name]) => !asked || asked.split(',').includes(name))) {
  const { png, farPng, offColour, brightness, grain } = await page.evaluate((from, size) => window.meadowStage.handOver(from, ...size), sight, [Number(width), Number(height)]);
  const isTorn = offColour > HANDOVER.offColour || grain < HANDOVER.grain[0] || grain > HANDOVER.grain[1];
  if (isTorn) process.exitCode = 1;
  console.log(`${isTorn ? 'FAIL' : 'ok'} ${name}, painted grass is ${(offColour * 100).toFixed(0)}% off the colour of the grown, ${(HANDOVER.offColour * 100).toFixed(0)}% at most, ${brightness.toFixed(2)} as bright, with ${grain.toFixed(2)} of its grain, ${HANDOVER.grain.join(' to ')}`);
  if (!folder) continue;
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, `${name}.png`), Buffer.from(png.split(',')[1], 'base64'));
  await writeFile(join(folder, `${name}-painted.png`), Buffer.from(farPng.split(',')[1], 'base64'));
}
if (!asked || asked.split(',').includes('spared')) {
  const costs = [];
  for (const detail of [1, 0]) {
    const { corners, painted } = await page.evaluate((from, size) => window.meadowStage.photograph(from, ...size), { ...SPARED, detail }, [Number(width), Number(height)]);
    costs.push({ corners: sumOf(Object.values(corners).flat()), pixels: sumOf(Object.values(painted)) });
  }
  const [full, lowest] = costs;
  const shares = Object.keys(MOST_AT_LOWEST).map((part) => ({ part, share: lowest[part] / full[part], limit: MOST_AT_LOWEST[part] }));
  const isOver = shares.some(({ share, limit }) => share > limit);
  if (isOver) process.exitCode = 1;
  console.log(`${isOver ? 'FAIL' : 'ok'} spared, the lowest detail draws ${shares.map(({ part, share, limit }) => `${(share * 100).toFixed(0)}% of the ${part} of full detail, ${(limit * 100).toFixed(0)}% at most`).join('; ')}`);
}
await browser.close();
server.closeAllConnections();
server.close();
