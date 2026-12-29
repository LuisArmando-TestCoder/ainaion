import puppeteer from 'puppeteer-core';
import { browserArgs, browserPath } from './browser-path.mjs';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const HEIGHT_TOLERANCE = 2e-3;
const NOISE_TOLERANCE = 1e-4;
const BIOME_TOLERANCE = 1e-3;
const TRAILS = { metresApart: 0.05, coastApart: 0.05, leastNear: 100 };
const PRINT_TOLERANCE = 2e-3;
const GARDEN_EDGE_SHARE = 0.01;
const LAMP_TOLERANCE = 0.01;
const FOG_TOLERANCE = 1e-3;
const MOTES = { chambers: 7, sweptMetresPerSecond: 0.35 };
const SEEDS = [7, 1, 2024];
const PLANETS = ['first', 'strange', 'large', 'voluna'];
const LEAP = { seconds: 360, whale: 2, from: [0.4, -1, -0.1], neonShare: 0.02 };

const NOON = { places: ['opening', 'grass', 'sand', 'canyon'], leastGlow: 0.05, mostGlow: 0.35, whiteShare: 0.01 };

function keepFinishTextures() {
  const { createTexture } = GPUDevice.prototype;
  const kept = {};
  GPUDevice.prototype.createTexture = function (descriptor) {
    const isKept = ['bloom 0', 'settled picture'].includes(descriptor.label);
    const texture = createTexture.call(this, isKept ? { ...descriptor, usage: descriptor.usage | GPUTextureUsage.COPY_SRC } : descriptor);
    if (isKept) kept[descriptor.label] = { device: this, texture };
    return texture;
  };
  window.meanLight = async (label) => {
    const { device, texture } = kept[label];
    const bytesPerRow = Math.ceil((texture.width * 8) / 256) * 256;
    const buffer = device.createBuffer({ size: bytesPerRow * texture.height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow }, [texture.width, texture.height]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const halves = new Uint16Array(buffer.getMappedRange());
    const wide = (half) => (half >> 10 ? 2 ** ((half >> 10) - 15) * (1 + (half & 1023) / 1024) : (half & 1023) * 2 ** -24);
    let sum = 0;
    for (let y = 0; y < texture.height; y++) {
      for (let x = 0; x < texture.width; x++) {
        const at = (y * bytesPerRow) / 2 + x * 4;
        sum += 0.2126 * wide(halves[at]) + 0.7152 * wide(halves[at + 1]) + 0.0722 * wide(halves[at + 2]);
      }
    }
    buffer.destroy();
    return sum / (texture.width * texture.height);
  };
}

const bundle = await build({ entryPoints: ['verify/height-agreement.ts', 'verify/biome-agreement.ts', 'verify/trail-agreement.ts', 'verify/garden-agreement.ts', 'verify/floating-lantern-agreement.ts', 'verify/mote-agreement.ts', 'verify/giant-print-agreement.ts', 'verify/saturn-agreement.ts', 'verify/relativity-agreement.ts', 'verify/ground-kept.ts', 'verify/land-fog-agreement.ts', 'verify/shader-compilation.ts'], bundle: true, format: 'esm', write: false, outdir: 'verify-out', loader: { '.bin': 'binary' } });
const page = `<!doctype html>${bundle.outputFiles.map((file) => `<script type="module">${file.text}</script>`).join('')}`;
const server = createServer(async ({ url }, response) => response.end(url.startsWith('/world') ? await readFile('dist/index.html') : page));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const LOADING_MILLISECONDS = 600000;
const browser = await puppeteer.launch({
  protocolTimeout: 900000,
  executablePath: browserPath(),
  headless: 'new',
  args: browserArgs,
  protocolTimeout: LOADING_MILLISECONDS,
});
const tab = await browser.newPage();
await tab.goto(`http://127.0.0.1:${server.address().port}/`);
await tab.waitForFunction(() => typeof window.measureAgreement === 'function' && typeof window.compileShaders === 'function' && typeof window.measureBiomeAgreement === 'function' && typeof window.measureTrailAgreement === 'function' && typeof window.measureGardenAgreement === 'function' && typeof window.measureFloatingLanternAgreement === 'function' && typeof window.measureMoteAgreement === 'function' && typeof window.measureGiantPrintAgreement === 'function' && typeof window.measureSaturnAgreement === 'function' && typeof window.measureGroundKept === 'function' && typeof window.measureLandFogAgreement === 'function');
let failed = false;
for (const planet of PLANETS) for (const { shader, errors } of await tab.evaluate((which) => window.compileShaders(which), planet)) {
  failed ||= errors.length > 0;
  console.log(`${errors.length ? 'FAIL' : 'ok'} shader ${shader} compiles for the ${planet} planet${errors.length ? `:\n  ${errors.join('\n  ')}` : ''}`);
}
const relativity = await tab.evaluate(() => window.measureRelativityAgreement());
const relativityOk = relativity.waysApart < 1e-3 && relativity.lightApart < 2e-3;
failed ||= !relativityOk;
console.log(`${relativityOk ? 'ok' : 'FAIL'} ${relativity.samples} ways of looking near the speed of light, ${relativity.waysApart.toExponential(2)} apart, and their light, ${relativity.lightApart.toExponential(2)} apart`);
const saturn = await tab.evaluate(() => window.measureSaturnAgreement());
const saturnOk = saturn.ringsApart < 2e-3 && saturn.raysApart < 2e-3 && saturn.rocksMetresApart < 0.5;
failed ||= !saturnOk;
console.log(`${saturnOk ? 'ok' : 'FAIL'} ${saturn.samples} points of Saturn's rings, ${saturn.ringsApart.toExponential(2)} apart, and rays past the black hole, ${saturn.raysApart.toExponential(2)} apart, and meteorites, ${saturn.rocksMetresApart.toFixed(3)} m apart`);
const kept = await tab.evaluate(() => window.measureGroundKept());
const keptOk = kept.leastOfGround > 0.999 && kept.mostOfBarrier < 0.001;
failed ||= !keptOk;
console.log(`${keptOk ? 'ok' : 'FAIL'} between the eye and the being the veil keeps ${(100 * kept.leastOfGround).toFixed(1)}% of the ground at ${kept.samples} places, and ${(100 * kept.mostOfBarrier).toFixed(1)}% of what stands before the chest`);
const fog = await tab.evaluate(() => window.measureLandFogAgreement());
const fogOk = fog.sharesApart <= FOG_TOLERANCE && fog.partly > fog.samples / 20;
failed ||= !fogOk;
console.log(`${fogOk ? 'ok' : 'FAIL'} ${fog.samples} places in and round the fog of the land, ${fog.partly} of them where it ends softly, ${fog.sharesApart.toExponential(2)} of a share apart`);
const motes = await tab.evaluate(() => window.measureMoteAgreement());
const motesOk = motes.length === MOTES.chambers && motes.every(({ swept }) => swept <= MOTES.sweptMetresPerSecond);
failed ||= !motesOk;
console.log(`${motesOk ? 'ok  ' : 'FAIL'} the motes of ${motes.length} chambers keep their place while the being runs: swept along at ${motes.map(({ swept }) => swept.toFixed(2)).join(', ')} m/s at most`);
const lamps = await tab.evaluate(() => window.measureFloatingLanternAgreement());
const lampsOk = lamps.metresApart <= LAMP_TOLERANCE && lamps.liftApart <= LAMP_TOLERANCE;
failed ||= !lampsOk;
console.log(`${lampsOk ? 'ok' : 'FAIL'} ${lamps.samples} moments of a floating lantern, ${lamps.metresApart.toExponential(2)} m and ${lamps.liftApart.toExponential(2)} of a lift apart`);
const prints = await tab.evaluate(() => window.measureGiantPrintAgreement());
const printsOk = prints.metresApart <= PRINT_TOLERANCE && prints.pressed > prints.samples / 20;
failed ||= !printsOk;
console.log(`${printsOk ? 'ok' : 'FAIL'} ${prints.samples} places in a giant's prints, ${prints.pressed} of them pressed in, ${prints.metresApart.toExponential(2)} m apart`);
for (const [seed, planet] of SEEDS.flatMap((each) => PLANETS.map((planet) => [each, planet]))) {
  const report = await tab.evaluate((s, which) => window.measureAgreement(s, which), seed, planet);
  const ok = report.heightError <= HEIGHT_TOLERANCE && report.noiseError <= NOISE_TOLERANCE;
  failed ||= !ok;
  console.log(`${ok ? 'ok' : 'FAIL'} seed ${seed}, ${planet} planet: ${report.samples} sphere points, surface height ${report.heightError.toExponential(2)} m, noise ${report.noiseError.toExponential(2)}`);
  const biomes = await tab.evaluate((s, which) => window.measureBiomeAgreement(s, which), seed, planet);
  const biomesOk = biomes.weightError <= BIOME_TOLERANCE;
  failed ||= !biomesOk;
  console.log(`${biomesOk ? 'ok' : 'FAIL'} seed ${seed}, ${planet} planet: ${biomes.samples} ground points, biome weights ${biomes.weightError.toExponential(2)}`);
  if (planet !== 'first') continue;
  const gardens = await tab.evaluate((s) => window.measureGardenAgreement(s), seed);
  const gardensOk = gardens.inGardens > gardens.samples / 3 && gardens.disagreeing <= gardens.samples * GARDEN_EDGE_SHARE;
  failed ||= !gardensOk;
  console.log(`${gardensOk ? 'ok' : 'FAIL'} seed ${seed}: ${gardens.samples} garden points, ${gardens.inGardens} inside a garden, ${gardens.disagreeing} laid out differently on the GPU`);
}
for (const seed of SEEDS) {
  const trails = await tab.evaluate((s) => window.measureTrailAgreement(s), seed);
  const trailsOk = trails.near >= TRAILS.leastNear && trails.metresApart <= TRAILS.metresApart && trails.coastApart <= TRAILS.coastApart;
  failed ||= !trailsOk;
  console.log(`${trailsOk ? 'ok' : 'FAIL'} seed ${seed}: ${trails.near} places beside a trail of the woods, painted ${trails.metresApart.toExponential(2)} m from where the plants leave it free, and the mist's coast ${trails.coastApart.toExponential(2)} m from the coast itself`);
}
const world = await browser.newPage();
await world.evaluateOnNewDocument(keepFinishTextures);
await world.goto(`http://127.0.0.1:${server.address().port}/world?frozen`);
await world.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 900000 });
const stopped = await world.evaluate(async () => {
  for (let frame = 0; frame < 3 && document.body.dataset.state !== 'failed'; frame++) {
    window.ainaion.advance(0.1);
    await window.ainaion.capture(64, 36);
  }
  return document.body.dataset.state === 'failed' ? document.getElementById('notice').textContent : '';
});
failed ||= stopped !== '';
console.log(stopped ? `FAIL the built world stops: ${stopped}` : 'ok the built world starts and draws without a GPU error');
const neonShare = await world.evaluate(async ({ seconds, whale, from }) => {
  const [width, height] = [320, 180];
  window.ainaion.watchWhale(whale, from);
  window.ainaion.skip(seconds);
  for (let frame = 0; frame < 6; frame++) {
    await window.ainaion.capture(64, 36);
    window.ainaion.advance(0.1);
  }
  const picture = new Image();
  picture.src = await window.ainaion.capture(width, height);
  await picture.decode();
  const pen = new OffscreenCanvas(width, height).getContext('2d');
  pen.drawImage(picture, 0, 0);
  const { data } = pen.getImageData(0, 0, width, height);
  let neon = 0;
  for (let at = 0; at < data.length; at += 4) {
    const colours = [data[at], data[at + 1], data[at + 2]];
    if (Math.max(...colours) > 150 && Math.max(...colours) - Math.min(...colours) > 90) neon += 1;
  }
  return neon / (width * height);
}, LEAP);
const nebulaOk = neonShare > LEAP.neonShare;
failed ||= !nebulaOk;
console.log(`${nebulaOk ? 'ok' : 'FAIL'} after the clock leaps, a whale's nebula still shines over ${(100 * neonShare).toFixed(1)}% of the picture`);
await world.evaluate(() => window.ainaion.watchWhale(null));
for (const place of NOON.places) {
  const { glow, white } = await world.evaluate(async (at) => {
    const [width, height] = [320, 180];
    document.querySelector(`[data-place="${at}"]`)?.click();
    window.ainaion.advance(0.2);
    document.querySelector('[data-hour="noon"]:not([data-place])').click();
    window.ainaion.advance(1.3);
    for (let frame = 0; frame < 20; frame++) {
      window.ainaion.advance(0.1);
      await window.ainaion.capture(width, height);
    }
    const picture = new Image();
    picture.src = await window.ainaion.capture(width, height);
    await picture.decode();
    const pen = new OffscreenCanvas(width, height).getContext('2d');
    pen.drawImage(picture, 0, 0);
    const { data } = pen.getImageData(0, 0, width, height);
    let burnt = 0;
    for (let pixel = 0; pixel < data.length; pixel += 4) if (Math.min(data[pixel], data[pixel + 1], data[pixel + 2]) > 250) burnt += 1;
    const strength = window.ainaion.settings.picture.FINISH.noonBloomStrength;
    return { glow: (strength * (await window.meanLight('bloom 0'))) / (await window.meanLight('settled picture')), white: burnt / (width * height) };
  }, place);
  const noonOk = glow > NOON.leastGlow && glow < NOON.mostGlow && white < NOON.whiteShare;
  failed ||= !noonOk;
  console.log(`${noonOk ? 'ok' : 'FAIL'} at noon the glow over ${place} is ${(100 * glow).toFixed(1)}% of its light, and ${(100 * white).toFixed(2)}% of the picture is burnt white`);
}
await browser.close();
server.closeAllConnections();
server.close();
process.exit(failed ? 1 : 0);
