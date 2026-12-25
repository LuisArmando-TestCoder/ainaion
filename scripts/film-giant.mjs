/** @central Films a giant's walk in the real renderer, one simulated moment after another, into a folder of pictures. It names every frame that flashes: one whose pixels differ from the frames on both sides while those two agree. Run after `npm run build`. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';

const VIEWS = {
  whole: { from: [1.45, 0.1, 0.5], at: [0, 0, 0] },
  feet: { from: [0.5, 0, 0.35], at: [0, -0.5, 0.05] },
  print: { from: [0.32, -0.33, -0.55], at: [-0.02, -0.5, -0.32] },
  cascade: { from: [0.3, -0.38, 0.3], at: [0.02, -0.46, 0.1] },
  wing: { from: [0.75, 0.45, -0.35], at: [0, 0.2, 0] },
  lighter: { settlesFrom: [1.3, 0.1, 0.45], from: [3.5, 0.3, 1.2], at: [0, 0, 0] },
  plain: { settlesFrom: [5, 0.8, 1.7], from: [9.5, 1.5, 3.2], at: [0, 0, 0] },
};
const FLASH = { change: 40, agreement: 12 };
const [folder, name = 'whole', startArg = '4', framesArg = '24', secondsArg = '0.0167', widthArg = '480'] = process.argv.slice(2);
const view = VIEWS[name];
if (!folder || !view) throw new Error(`usage: node scripts/film-giant.mjs <folder> <${Object.keys(VIEWS).join('|')}> [start seconds] [frames] [seconds between] [width]`);
const [start, frames, between, width] = [startArg, framesArg, secondsArg, widthArg].map(Number);

const html = await readFile('dist/index.html');
const server = createServer((_, response) => response.end(html));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist'],
  protocolTimeout: 600000,
});
const page = await browser.newPage();
page.on('pageerror', (error) => console.log('[pageerror]', error.message));
await page.goto(`http://127.0.0.1:${server.address().port}/?frozen`);
await page.waitForFunction(() => document.body.dataset.state !== 'loading', { timeout: 300000 });
await mkdir(folder, { recursive: true });

await page.evaluate(async (view, start) => {
  const { ainaion } = window;
  document.querySelector('[data-place="giant"]').click();
  ainaion.openMenu(0);
  ainaion.watchGiant(0, { ...view, from: view.settlesFrom ?? view.from });
  ainaion.advance(start);
  for (let settling = 0; settling < 3; settling++) await ainaion.capture(64, 36);
  ainaion.watchGiant(0, view);
}, view, start);

const flashes = [];
for (let frame = 0; frame < frames; frame++) {
  const { image, flashing, giant, state } = await page.evaluate(async (between, width, flash) => {
    const { ainaion } = window;
    ainaion.advance(between);
    const height = Math.round((width * 9) / 16);
    const image = await ainaion.capture(width, height);
    const picture = await createImageBitmap(await (await fetch(image)).blob());
    const canvas = new OffscreenCanvas(width, height).getContext('2d');
    canvas.drawImage(picture, 0, 0);
    const pixels = canvas.getImageData(0, 0, width, height).data;
    const [before, middle] = window.lastFrames ?? [];
    window.lastFrames = [middle, pixels];
    let flashing = 0;
    for (let index = 1; before && index < pixels.length; index += 4) {
      const isAgreed = Math.abs(before[index] - pixels[index]) < flash.agreement;
      if (isAgreed && Math.abs(middle[index] - pixels[index]) > flash.change) flashing += 1;
    }
    return { image, flashing: flashing / (width * height), giant: ainaion.state().giants[0], state: document.body.dataset.state };
  }, between, width, FLASH);
  if (state === 'failed') throw new Error('the world stopped with an error');
  await writeFile(`${folder}/${String(frame).padStart(3, '0')}.png`, Buffer.from(image.split(',')[1], 'base64'));
  flashes.push(flashing);
  console.log(frame, `walked ${giant.travelled.toFixed(1)} m, version ${giant.levels.join('+')}, ${(flashing * 100).toFixed(3)} % of the frame before flashed`);
}
await browser.close();
server.closeAllConnections();
server.close();
